"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountHandler = void 0;
const admin = __importStar(require("firebase-admin"));
const firebaseAdmin_1 = require("./firebaseAdmin");
const sessionController_1 = require("./sessionController");
const crypto_1 = __importDefault(require("crypto"));
class AccountHandler {
    hashPassword(password) {
        const salt = crypto_1.default.randomBytes(16).toString('hex');
        const derived = crypto_1.default.scryptSync(password, salt, 64).toString('hex');
        return `scrypt$${salt}$${derived}`;
    }
    verifyPassword(password, storedPassword) {
        if (!storedPassword)
            return false;
        if (storedPassword.startsWith('scrypt$')) {
            const parts = storedPassword.split('$');
            if (parts.length !== 3)
                return false;
            const [, salt, originalHash] = parts;
            const derived = crypto_1.default.scryptSync(password, salt, 64);
            const originalBuf = Buffer.from(originalHash, 'hex');
            if (derived.length !== originalBuf.length)
                return false;
            return crypto_1.default.timingSafeEqual(derived, originalBuf);
        }
        // Fallback for legacy plaintext passwords in Firestore
        const a = Buffer.from(password);
        const b = Buffer.from(storedPassword);
        return a.length === b.length && crypto_1.default.timingSafeEqual(a, b);
    }
    GetAccount(userId) {
        return __awaiter(this, void 0, void 0, function* () {
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const account = yield firebase.getDocument("User", userId);
            if (!account)
                return null;
            const { password: _password } = account, safeAccount = __rest(account, ["password"]);
            return safeAccount;
        });
    }
    LoginAsMember(joinCode, memberName) {
        return __awaiter(this, void 0, void 0, function* () {
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const sessionController = sessionController_1.SessionController.GetInstance();
            try {
                const accounts = yield firebase.queryDocuments("User", ref => ref.where("joinCode", "==", joinCode));
                // check if account is not exit
                if (accounts.length === 0)
                    return { isSuccess: false, userId: "", role: "", userName: "", memberName: "" };
                const account = accounts[0];
                return { isSuccess: true, userId: account.id, role: "member", userName: account.userName, memberName: memberName };
            }
            catch (err) {
                console.log("login err: ", err);
                throw err;
            }
        });
    }
    LoginAsAdmin(email, password) {
        return __awaiter(this, void 0, void 0, function* () {
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            try {
                const accounts = yield firebase.queryDocuments("User", ref => ref.where("email", "==", email));
                if (accounts.length === 0)
                    return { isSuccess: false, userId: "", role: "", userName: "", memberName: "" };
                const account = accounts[0];
                if (!this.verifyPassword(password, account.password)) {
                    return { isSuccess: false, userId: "", role: "", userName: "", memberName: "" };
                }
                // Upgrade legacy plaintext password to scrypt hash on successful login
                if (!account.password.startsWith('scrypt$')) {
                    yield firebase.updateDocument("User", account.id, {
                        password: this.hashPassword(password)
                    });
                }
                return { isSuccess: true, userId: account.id, role: "admin", userName: account.userName, memberName: "" };
            }
            catch (err) {
                console.log("login err: ", err);
                throw err;
            }
        });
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
    CreateAccount(userName_1, email_1) {
        return __awaiter(this, arguments, void 0, function* (userName, email, password = "") {
            function generateUniqueString() {
                const timePart = Date.now().toString(36);
                const randomPart = crypto_1.default.randomBytes(5).toString('hex');
                return timePart + randomPart;
            }
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            try {
                const existingByEmail = yield firebase.queryDocuments("User", ref => ref.where("email", "==", email));
                if (existingByEmail.length > 0) {
                    return { created: false, reason: "Email already exists" };
                }
                const existingByName = yield firebase.queryDocuments("User", ref => ref.where("userName", "==", userName));
                if (existingByName.length > 0) {
                    return { created: false, reason: "Username already exists" };
                }
                const newAccount = {
                    id: '',
                    userName: userName,
                    email: email,
                    password: this.hashPassword(password),
                    forms: [],
                    joinCode: generateUniqueString()
                };
                const userId = yield firebase.createDocument("User", newAccount);
                return { created: true, userId };
            }
            catch (err) {
                console.log("signup err: ", err);
                throw err;
            }
        });
    }
    CreateForm(userId) {
        return __awaiter(this, void 0, void 0, function* () {
            const fdb = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            try {
                const user = yield fdb.getDocument("User", userId);
                if (user) {
                    const newForm = {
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
                    };
                    yield fdb.updateDocument("User", userId, {
                        forms: admin.firestore.FieldValue.arrayUnion(newForm)
                    });
                    return newForm;
                }
                else {
                    throw new Error("cannot create form");
                }
            }
            catch (err) {
                throw err;
            }
        });
    }
    CreateFormConfig(headers, userId, formId) {
        return __awaiter(this, void 0, void 0, function* () {
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const user = yield firebase.getDocument("User", userId);
            if (user) {
                // let data: StoredAccount = user
                user.forms = user.forms.map(form => {
                    if (form.formId === formId) {
                        return Object.assign(Object.assign({}, form), { config: Object.assign(Object.assign({}, form.config), { sheetHeader: headers }) });
                    }
                    return form;
                });
                yield firebase.updateDocument("User", userId, user);
            }
            else {
                throw new Error("createForm failed");
            }
        });
    }
    SaveFormConfig(userId, formId, changeData) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
                const user = yield firebase.getDocument("User", userId);
                if (user) {
                    const updateForm = user.forms.map(item => {
                        if (item.formId === formId) {
                            return changeData;
                        }
                        return item;
                    });
                    // console.log(JSON.stringify(updateForm, null, 2));
                    yield firebase.updateDocument("User", userId, {
                        forms: updateForm
                    });
                }
                else {
                    throw new Error("cant find this user");
                }
            }
            catch (err) {
                throw err;
            }
        });
    }
}
exports.AccountHandler = AccountHandler;
