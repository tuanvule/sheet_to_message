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
Object.defineProperty(exports, "__esModule", { value: true });
exports.FirebaseAdminControler = void 0;
const admin = __importStar(require("firebase-admin"));
class FirebaseAdminControler {
    constructor() {
        this.initialized = false;
        this.db = null;
    }
    static getInstance() {
        if (!FirebaseAdminControler.instance) {
            FirebaseAdminControler.instance = new FirebaseAdminControler();
        }
        return FirebaseAdminControler.instance;
    }
    checkInitialization() {
        if (!this.initialized || !this.db) {
            throw new Error("Firebase Admin not initialized. Call initialize() first.");
        }
    }
    initialize(key) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.initialized)
                return; // Already initialized
            if (!key)
                throw new Error("Missing config for Firebase Controller initialization");
            try {
                // const serviceAccount = require(key);
                admin.initializeApp({
                    credential: admin.credential.cert(key)
                });
                this.db = admin.firestore();
                this.initialized = true;
            }
            catch (error) {
                console.error("Error initializing Firebase Admin:", error);
                throw new Error("Failed to initialize Firebase Admin");
            }
        });
    }
    sendNotification(payload, deviceToken) {
        return __awaiter(this, void 0, void 0, function* () {
            console.log("Sending notification, unreadCount:", payload.unreadCount);
            try {
                if (Array.isArray(deviceToken)) {
                    const messages = deviceToken.map(token => ({
                        notification: {
                            title: payload.title,
                            body: payload.body,
                        },
                        data: {
                            unreadCount: `${payload.unreadCount}`
                        },
                        token
                    }));
                    const responses = yield Promise.all(messages.map(message => admin.messaging().send(message)));
                    return responses;
                }
                else {
                    const message = {
                        notification: {
                            title: payload.title,
                            body: payload.body,
                        },
                        data: {
                            unreadCount: '0'
                        },
                        token: deviceToken
                    };
                    return yield admin.messaging().send(message);
                }
            }
            catch (e) {
                console.error("Error sending notification:", e);
                throw e; // Consider re-throwing for better error handling upstream
            }
        });
    }
    createDocument(collection, data) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                const docRef = yield this.db.collection(collection).add(Object.assign({}, data));
                return docRef.id;
            }
            catch (error) {
                console.error("Error creating document:", error);
                throw new Error("Failed to create document");
            }
        });
    }
    createDocumentIfNotExists(collection, data, uniqueField) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                const querySnapshot = yield this.db.collection(collection)
                    .where(uniqueField, "==", data[uniqueField])
                    .get();
                console.log(querySnapshot.empty);
                if (!querySnapshot.empty)
                    return querySnapshot.docs[0].id;
                const docRef = yield this.db.collection(collection).add(Object.assign({}, data));
                return docRef.id;
            }
            catch (error) {
                console.error("Error creating document:", error);
                throw new Error("Failed to create document");
            }
        });
    }
    setDocument(collection_1, docId_1, data_1) {
        return __awaiter(this, arguments, void 0, function* (collection, docId, data, merge = false) {
            this.checkInitialization();
            try {
                yield this.db.collection(collection).doc(docId).set(Object.assign({}, data), { merge });
            }
            catch (error) {
                console.error("Error setting document:", error);
                throw new Error("Failed to set document");
            }
        });
    }
    /**
     * Update a document in Firestore
     */
    updateDocument(collection, docId, data) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                yield this.db.collection(collection).doc(docId).update(Object.assign({}, data));
            }
            catch (error) {
                console.error("Error updating document:", error);
                throw new Error("Failed to update document");
            }
        });
    }
    updateMultiDocument(collection, docIds, data) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            const chunkSize = 500;
            try {
                for (let i = 0; i < docIds.length; i += chunkSize) {
                    const chunk = docIds.slice(i, i + chunkSize);
                    yield this.runBatch((batch) => {
                        for (const id of chunk) {
                            const ref = this.db.collection(collection).doc(id);
                            batch.update(ref, data);
                        }
                    });
                }
            }
            catch (error) {
                console.error("Error update document:", error);
                throw new Error("Failed to update multiple document");
            }
        });
    }
    /**
     * Delete a document from Firestore
     */
    deleteDocument(collection, docId) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                yield this.db.collection(collection).doc(docId).delete();
            }
            catch (error) {
                console.error("Error deleting document:", error);
                throw new Error("Failed to delete document");
            }
        });
    }
    deleteMultiDocument(collection, docIds) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            const chunkSize = 500;
            try {
                for (let i = 0; i < docIds.length; i += chunkSize) {
                    const chunk = docIds.slice(i, i + chunkSize);
                    yield this.runBatch((batch) => {
                        for (const id of chunk) {
                            const ref = this.db.collection(collection).doc(id);
                            batch.delete(ref);
                        }
                    });
                }
            }
            catch (error) {
                console.error("Error deleting document:", error);
                throw new Error("Failed to delete multiple document");
            }
        });
    }
    /**
     * Get a single document from Firestore
     */
    getDocument(collection, docId) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                const docSnap = yield this.db.collection(collection).doc(docId).get();
                if (!docSnap.exists) {
                    return null;
                }
                return Object.assign(Object.assign({}, docSnap.data()), { id: docSnap.id });
            }
            catch (error) {
                console.error("Error getting document:", error);
                throw new Error("Failed to get document");
            }
        });
    }
    /**
   * Get all documents from a collection
   */
    getCollection(collection) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                const querySnap = yield this.db.collection(collection).get();
                if (querySnap.empty) {
                    return [];
                }
                return querySnap.docs.map(doc => (Object.assign({ id: doc.id }, doc.data())));
            }
            catch (error) {
                console.error("Error getting collection:", error);
                throw new Error("Failed to get collection");
            }
        });
    }
    /**
     * Query documents from a collection
     */
    queryDocuments(collection, queryFn) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                let query = this.db.collection(collection);
                if (queryFn) {
                    query = queryFn(query);
                }
                const snapshot = yield query.get();
                // console.log(snapshot)
                if (snapshot.empty) {
                    return [];
                }
                return snapshot.docs.map(doc => (Object.assign(Object.assign({}, doc.data()), { id: doc.id })));
            }
            catch (error) {
                console.error("Error querying documents:", error);
                throw new Error("Failed to query documents");
            }
        });
    }
    /**
     * Count documents matching a query without fetching document bodies
     */
    countDocuments(collection, queryFn) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                let query = this.db.collection(collection);
                if (queryFn) {
                    query = queryFn(query);
                }
                const snapshot = yield query.count().get();
                return snapshot.data().count;
            }
            catch (error) {
                console.error("Error counting documents:", error);
                throw new Error("Failed to count documents");
            }
        });
    }
    /**
     * Run a batch operation
     */
    runBatch(batchOperations) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                const batch = this.db.batch();
                batchOperations(batch);
                yield batch.commit();
            }
            catch (error) {
                console.error("Error in batch operation:", error);
                throw new Error("Failed to run batch operation");
            }
        });
    }
    /**
     * Run a transaction
     */
    runTransaction(transactionFn) {
        return __awaiter(this, void 0, void 0, function* () {
            this.checkInitialization();
            try {
                return yield this.db.runTransaction(transactionFn);
            }
            catch (error) {
                console.error("Error in transaction:", error);
                throw new Error("Failed to run transaction");
            }
        });
    }
}
exports.FirebaseAdminControler = FirebaseAdminControler;
