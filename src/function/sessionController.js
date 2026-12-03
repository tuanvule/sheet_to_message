"use strict";
// file này không sài !!!!!!!!!!!!!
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
exports.SessionController = void 0;
const firebaseAdmin_1 = require("./firebaseAdmin");
class SessionController {
    static GetInstance() {
        if (!SessionController.instance) {
            SessionController.instance = new SessionController();
        }
        return SessionController.instance;
    }
    GetSessionState(sessionId) {
        return __awaiter(this, void 0, void 0, function* () {
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const session = yield firebase.getDocument("sessions", sessionId);
            if (!session)
                return null;
            return session;
        });
    }
    // public async CreateSession(userId: string, role: string): Promise<string> {
    //     const firebase = FirebaseAdminControler.getInstance();
    //     const docId = await firebase.createDocument("sessions", {
    //         userId,role,createTime: Date.now(),
    //     })
    //     return docId;
    // }
    CheckSession(sessionId) {
        return __awaiter(this, void 0, void 0, function* () {
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            // sessionId = docId
            const session = firebase.getDocument("sessions", sessionId);
            if (!session)
                return false;
            return true;
        });
    }
    DelExpiredSesion() {
        return __awaiter(this, void 0, void 0, function* () {
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const month2MiliSec = 2592000000;
            const expriredTime = Date.now() - month2MiliSec;
            const expriredSesions = yield firebase.queryDocuments("sessions", ref => ref.where("createTime", "<", expriredTime));
            const expriredSesionsId = expriredSesions.map((data) => data.id);
            yield firebase.deleteMultiDocument("sessions", expriredSesionsId);
        });
    }
}
exports.SessionController = SessionController;
