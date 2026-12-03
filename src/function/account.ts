import * as admin from 'firebase-admin';
import { FirebaseAdminControler } from "./firebaseAdmin";
import { SessionController } from "./sessionController";
import crypto from 'crypto';

export interface Status {
    isSuccess: boolean,
    userId: string,
    role: string,
    userName: string,
    memberName: string,
}

interface StoredForm {
    formId: string,
    formName: string,
    config: {
        messageType: string,
        convertedHeader: {
            fixedHeader: {},
            laybelHeader: {}
        },
        sheetHeader: Array<string>,
        filterKeys: Array<string>,
    }
}

export interface StoredAccount {
    id: string,
    userName: string,
    email: string,
    password: string,
    forms: Array<StoredForm>,
    joinCode: string,
}

export interface ChangePassFormat {
    old: string,
    new: string
}

export class AccountHandler {
    private hashPassword(password: string): string {
        const salt = crypto.randomBytes(16).toString('hex');
        const derived = crypto.scryptSync(password, salt, 64).toString('hex');
        return `scrypt$${salt}$${derived}`;
    }

    private verifyPassword(password: string, storedPassword: string): boolean {
        if (!storedPassword) return false;
        if (storedPassword.startsWith('scrypt$')) {
            const parts = storedPassword.split('$');
            if (parts.length !== 3) return false;
            const [, salt, originalHash] = parts;
            const derived = crypto.scryptSync(password, salt, 64);
            const originalBuf = Buffer.from(originalHash, 'hex');
            if (derived.length !== originalBuf.length) return false;
            return crypto.timingSafeEqual(derived, originalBuf);
        }
        // Fallback for legacy plaintext passwords in Firestore
        const a = Buffer.from(password);
        const b = Buffer.from(storedPassword);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    public async GetAccount(userId: string): Promise<Omit<StoredAccount, 'password'> | null> {
        const firebase = FirebaseAdminControler.getInstance();
        const account: StoredAccount | null = await firebase.getDocument("User", userId);
        if (!account) return null;
        const { password: _password, ...safeAccount } = account;
        return safeAccount;
    }

    public async LoginAsMember(joinCode: string, memberName: string): Promise<Status> {
        const firebase = FirebaseAdminControler.getInstance();
        const sessionController = SessionController.GetInstance();
        try {
            const accounts: StoredAccount[] = await firebase.queryDocuments("User", 
                ref => ref.where("joinCode", "==", joinCode)
            );
            
            // check if account is not exit
            if(accounts.length === 0) return { isSuccess: false, userId: "", role: "", userName: "", memberName: ""}

            const account: StoredAccount = accounts[0];

            return { isSuccess: true, userId: account.id, role: "member", userName: account.userName, memberName: memberName };

        } catch(err) {
            console.log("login err: ", err);
            throw err;
        }
    }

    public async LoginAsAdmin(email: string, password: string): Promise<Status> {
        const firebase = FirebaseAdminControler.getInstance();
        try {
            const accounts: StoredAccount[] = await firebase.queryDocuments("User", 
                ref => ref.where("email", "==", email)
            );
            
            if(accounts.length === 0) return { isSuccess: false, userId: "", role: "", userName: "", memberName: ""};

            const account: StoredAccount = accounts[0];
            if (!this.verifyPassword(password, account.password)) {
                return { isSuccess: false, userId: "", role: "", userName: "", memberName: ""};
            }

            // Upgrade legacy plaintext password to scrypt hash on successful login
            if (!account.password.startsWith('scrypt$')) {
                await firebase.updateDocument("User", account.id, {
                    password: this.hashPassword(password)
                });
            }

            return { isSuccess: true, userId: account.id, role: "admin", userName: account.userName, memberName: "" };
        } catch(err) {
            console.log("login err: ", err);
            throw err;
        }
    }

    // public async ChangePassword(userName: string, menberPassword: ChangePassFormat, adminPass: ChangePassFormat | null) {
    //     const firebase = FirebaseAdminControler.getInstance();
    //     try {
    //         const accounts = await firebase.queryDocuments("User", ref => ref.where("userName", "==", userName))
    //         let response = {
    //             status: false,
    //             content: ""
    //         }
    //         if(accounts.length === 0) {
    //             response.content = "wrong userId or not exit"
    //         } else {
    //             const account = accounts[0];  
    //         }

    //     } catch(err) {
    //         console.log("login err: ", err);
    //         throw err;
    //     }
    // }

    public async CreateAccount(userName: string, email: string, password: string = ""): Promise<{ created: boolean; reason?: string; userId?: string }> {

        function generateUniqueString() {
            const timePart = Date.now().toString(36);
            const randomPart = crypto.randomBytes(5).toString('hex');
            return timePart + randomPart;
        }
        const firebase = FirebaseAdminControler.getInstance();
        try {
            const existingByEmail = await firebase.queryDocuments<StoredAccount>("User", ref => ref.where("email", "==", email));
            if (existingByEmail.length > 0) {
                return { created: false, reason: "Email already exists" };
            }
            const existingByName = await firebase.queryDocuments<StoredAccount>("User", ref => ref.where("userName", "==", userName));
            if (existingByName.length > 0) {
                return { created: false, reason: "Username already exists" };
            }

            const newAccount: StoredAccount = {
                id: '',
                userName: userName,
                email: email,
                password: this.hashPassword(password),
                forms: [],
                joinCode: generateUniqueString()
            }

            const userId = await firebase.createDocument("User", newAccount);
            return { created: true, userId };
        } catch(err) {
            console.log("signup err: ", err);
            throw err;
        }
    }

    public async CreateForm(userId: string): Promise<StoredForm> {
        const fdb = FirebaseAdminControler.getInstance()
        
        try {
            const user: StoredAccount | null = await fdb.getDocument("User",userId)
            if(user) {
                const newForm : StoredForm = {
                        formId: user.userName + `Form_${user.forms.length + 1}`,
                        formName: `Form_${user.forms.length + 1}`,
                        config: {
                            messageType: "message",
                            convertedHeader: {
                                fixedHeader: {},
                                laybelHeader: []
                            },
                            sheetHeader: [],
                            filterKeys: [],
                        }
                    }
                await fdb.updateDocument("User", userId, {
                    forms: admin.firestore.FieldValue.arrayUnion(newForm)  
                })
                return newForm
            } else {
                throw new Error("cannot create form")
            }
        } catch(err) {
            throw err
        }
    }

    public async CreateFormConfig(headers: string[], userId: string, formId: string) {
        const firebase = FirebaseAdminControler.getInstance()

        const user: StoredAccount | null = await firebase.getDocument("User", userId)
        if(user) {
            // let data: StoredAccount = user
            user.forms = user.forms.map(form => {
                if(form.formId === formId)  {
                    return {...form, config: {...form.config, sheetHeader: headers} }
                }
                return form
            })
    
            await firebase.updateDocument("User", userId, user)
        } else {
            throw new Error("createForm failed")
        }
    }

    public async SaveFormConfig(userId: string, formId: string, changeData: object) {
        try {
            const firebase = FirebaseAdminControler.getInstance()
            const user: StoredAccount | null = await firebase.getDocument("User", userId)
            if(user) {
                const updateForm = user.forms.map(item => {
                    if (item.formId === formId) {
                        return changeData;
                    }
                    return item;
                });
                // console.log(JSON.stringify(updateForm, null, 2));
                await firebase.updateDocument("User", userId, {
                    forms: updateForm
                })
            } else {
                throw new Error("cant find this user")
            }
        } catch (err) {
            throw err
        }
    }
}