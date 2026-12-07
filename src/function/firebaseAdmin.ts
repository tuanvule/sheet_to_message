import * as admin from 'firebase-admin';


const INVALID_TOKEN_ERRORS = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, string>; // Optional additional data
  imageUrl?: string; // Optional image URL
  unreadCount: Number;
}

export class FirebaseAdminControler {
  private static instance: FirebaseAdminControler;
  private initialized: boolean = false;
  private db: admin.firestore.Firestore | null = null;


  private constructor() { }

  public static getInstance(): FirebaseAdminControler {
    if (!FirebaseAdminControler.instance) {
      FirebaseAdminControler.instance = new FirebaseAdminControler();
    }
    return FirebaseAdminControler.instance;
  }
  private checkInitialization(): void {
    if (!this.initialized || !this.db) {
      throw new Error("Firebase Admin not initialized. Call initialize() first.");
    }
  }

  public async initialize(key: any): Promise<void> {
    if (this.initialized) return; // Already initialized

    if (!key) throw new Error("Missing config for Firebase Controller initialization");

    try {
      if (admin.apps.length === 0) {
        admin.initializeApp({
          credential: admin.credential.cert(key)
        });
      }

      this.db = admin.firestore();
      this.db.settings({ ignoreUndefinedProperties: true });
      this.initialized = true;
    } catch (error) {
      console.error("Error initializing Firebase Admin:", error);
      throw new Error("Failed to initialize Firebase Admin");
    }
  }

  public async sendNotification(payload: NotificationPayload, deviceToken: string | Array<string>) {
    console.log("Sending notification, unreadCount:", payload.unreadCount);
    const rawTokens = Array.isArray(deviceToken) ? deviceToken : [deviceToken];
    const tokens = [...new Set(rawTokens.filter(Boolean))];

    if (tokens.length === 0) return null;

    try {
      const messages: admin.messaging.Message[] = tokens.map((token) => ({
        notification: {
          title: payload.title,
          body: payload.body,
        },
        data: {
          unreadCount: `${payload.unreadCount}`
        },
        token,
      }));

      // 2. Dùng sendEach thay vì Promise.all để cô lập lỗi của từng token
      const batchResponse = await admin.messaging().sendEach(messages);

      // 3. Lọc danh sách token chết để dọn dẹp khỏi Firestore
      const invalidTokens: string[] = [];

      batchResponse.responses.forEach((resp, idx) => {
        if (!resp.success && resp.error) {
          const errorCode = resp.error.code;
          if (INVALID_TOKEN_ERRORS.has(errorCode)) {
            invalidTokens.push(tokens[idx]);
          } else {
            console.warn(`Lỗi tạm thời với token [${tokens[idx]}]:`, errorCode);
          }
        }
      });

      if (invalidTokens.length > 0) {
        // Chạy ngầm hoặc await tùy nhu cầu dọn dẹp DB của bạn
        await this.cleanupInvalidTokens(invalidTokens);
      }

      return batchResponse;
    } catch (e) {
      // Chỉ nhảy vào đây nếu lỗi kết nối mạng tổng hoặc sai cấu hình Firebase Admin SDK
      console.error("Critical error sending notification:", e);
      throw e;
    }
  }

  private async cleanupInvalidTokens(invalidTokens: string[]) {
    if (!invalidTokens.length) return;

    const db = admin.firestore();
    const COLLECTION_NAME = 'client_token'; // Thay bằng tên collection của bạn
    const FIELD_NAME = 'token';         // Thay bằng tên field chứa chuỗi token

    // Firestore giới hạn toán tử 'in' tối đa 30 phần tử mỗi lần query
    const CHUNK_SIZE = 30;

    for (let i = 0; i < invalidTokens.length; i += CHUNK_SIZE) {
      const chunk = invalidTokens.slice(i, i + CHUNK_SIZE);

      const snapshot = await db
        .collection(COLLECTION_NAME)
        .where(FIELD_NAME, 'in', chunk)
        .get();

      if (snapshot.empty) continue;

      const batch = db.batch();
      snapshot.forEach((doc) => {
        batch.delete(doc.ref);
      });

      await batch.commit();
    }

    console.log(`Đã xử lý xong ${invalidTokens.length} token không hợp lệ.`);
  }

  public async createDocument(collection: string, data: any): Promise<string> {
    this.checkInitialization();
    try {
      const docRef = await this.db!.collection(collection).add({
        ...data
      });

      return docRef.id;
    } catch (error) {
      console.error("Error creating document:", error);
      throw new Error("Failed to create document");
    }
  }

  public async createDocumentIfNotExists(collection: string, data: any, uniqueField: string): Promise<string> {
    this.checkInitialization();

    try {
      const querySnapshot = await this.db!.collection(collection)
        .where(uniqueField, "==", data[uniqueField])
        .where("userName", "==", data["userName"])
        .where("type", "==", data["type"])
        .get();

      console.log(querySnapshot.empty)
      if (!querySnapshot.empty) return querySnapshot.docs[0].id;
      const docRef = await this.db!.collection(collection).add({
        ...data
      });

      return docRef.id;
    } catch (error) {
      console.error("Error creating document:", error);
      throw new Error("Failed to create document");
    }
  }

  public async setDocument(collection: string, docId: string, data: any, merge: boolean = false): Promise<void> {
    this.checkInitialization();

    try {
      await this.db!.collection(collection).doc(docId).set({
        ...data,
      }, { merge });
    } catch (error) {
      console.error("Error setting document:", error);
      throw new Error("Failed to set document");
    }
  }

  /**
   * Update a document in Firestore
   */
  public async updateDocument(collection: string, docId: string, data: any): Promise<void> {
    this.checkInitialization();

    try {
      await this.db!.collection(collection).doc(docId).update({
        ...data,
      });
    } catch (error) {
      console.error("Error updating document:", error);
      throw new Error("Failed to update document");
    }
  }

  public async updateMultiDocument(collection: string, docIds: string[], data: any): Promise<void> {
    this.checkInitialization();
    const chunkSize = 500;

    try {
      for (let i = 0; i < docIds.length; i += chunkSize) {
        const chunk = docIds.slice(i, i + chunkSize);

        await this.runBatch((batch) => {
          for (const id of chunk) {
            const ref = this.db!.collection(collection).doc(id);
            batch.update(ref, data);
          }
        });
      }
    } catch (error) {
      console.error("Error update document:", error);
      throw new Error("Failed to update multiple document");
    }
  }

  /**
   * Delete a document from Firestore
   */
  public async deleteDocument(collection: string, docId: string): Promise<void> {
    this.checkInitialization();

    try {
      await this.db!.collection(collection).doc(docId).delete();
    } catch (error) {
      console.error("Error deleting document:", error);
      throw new Error("Failed to delete document");
    }
  }

  public async deleteMultiDocument(collection: string, docIds: string[]): Promise<void> {
    this.checkInitialization();
    const chunkSize = 500;

    try {
      for (let i = 0; i < docIds.length; i += chunkSize) {
        const chunk = docIds.slice(i, i + chunkSize);

        await this.runBatch((batch) => {
          for (const id of chunk) {
            const ref = this.db!.collection(collection).doc(id);
            batch.delete(ref);
          }
        });
      }
    } catch (error) {
      console.error("Error deleting document:", error);
      throw new Error("Failed to delete multiple document");
    }
  }

  /**
   * Get a single document from Firestore
   */
  public async getDocument<T>(collection: string, docId: string): Promise<T | null> {
    this.checkInitialization();

    try {
      const docSnap = await this.db!.collection(collection).doc(docId).get();

      if (!docSnap.exists) {
        return null;
      }

      return { ...docSnap.data(), id: docSnap.id } as T;
    } catch (error) {
      console.error("Error getting document:", error);
      throw new Error("Failed to get document");
    }
  }

  /**
 * Get all documents from a collection
 */
  public async getCollection<T>(collection: string): Promise<T[]> {
    this.checkInitialization();

    try {
      const querySnap = await this.db!.collection(collection).get();

      if (querySnap.empty) {
        return [];
      }

      return querySnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as T));
    } catch (error) {
      console.error("Error getting collection:", error);
      throw new Error("Failed to get collection");
    }
  }


  /**
   * Query documents from a collection
   */
  public async queryDocuments<T>(
    collection: string,
    queryFn?: (ref: admin.firestore.CollectionReference) => admin.firestore.Query
  ): Promise<T[]> {
    this.checkInitialization();

    try {
      let query: admin.firestore.Query = this.db!.collection(collection);

      if (queryFn) {
        query = queryFn(query as admin.firestore.CollectionReference);
      }

      const snapshot = await query.get();
      // console.log(snapshot)
      if (snapshot.empty) {
        return [];
      }

      return snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }) as T);
    } catch (error) {
      console.error("Error querying documents:", error);
      throw new Error("Failed to query documents");
    }
  }

  /**
   * Count documents matching a query without fetching document bodies
   */
  public async countDocuments(
    collection: string,
    queryFn?: (ref: admin.firestore.CollectionReference) => admin.firestore.Query
  ): Promise<number> {
    this.checkInitialization();

    try {
      let query: admin.firestore.Query = this.db!.collection(collection);
      if (queryFn) {
        query = queryFn(query as admin.firestore.CollectionReference);
      }
      const snapshot = await query.count().get();
      return snapshot.data().count;
    } catch (error) {
      console.error("Error counting documents:", error);
      throw new Error("Failed to count documents");
    }
  }

  /**
   * Run a batch operation
   */
  public async runBatch(batchOperations: (batch: admin.firestore.WriteBatch) => void): Promise<void> {
    this.checkInitialization();

    try {
      const batch = this.db!.batch();
      batchOperations(batch);
      await batch.commit();
    } catch (error) {
      console.error("Error in batch operation:", error);
      throw new Error("Failed to run batch operation");
    }
  }

  /**
   * Run a transaction
   */
  public async runTransaction<T>(
    transactionFn: (transaction: admin.firestore.Transaction) => Promise<T>
  ): Promise<T> {
    this.checkInitialization();

    try {
      return await this.db!.runTransaction(transactionFn);
    } catch (error) {
      console.error("Error in transaction:", error);
      throw new Error("Failed to run transaction");
    }
  }


}