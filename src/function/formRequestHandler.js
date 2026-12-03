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
exports.FormRequestHandler = void 0;
const firebaseAdmin_1 = require("./firebaseAdmin");
const abstract_1 = require("./abstract");
const webNotification_1 = require("./webNotification");
const admin = __importStar(require("firebase-admin"));
const reportListener = new abstract_1.Publisher();
const webNotificationInstance = new webNotification_1.WebNotification();
reportListener.addSubscriber(webNotificationInstance);
class FormRequestHandler {
    handleSubmit(payload, userName, formId) {
        return __awaiter(this, void 0, void 0, function* () {
            // const request_data: csvcRequest = { time,type,place,describe,requester, isHandled:false }
            let firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            yield firebase.createDocument("form_request", { submitData: payload, userName, formId, is_handled: false, is_deleting: false, history: [] });
            yield reportListener.notifySubscribers({ title: `Có báo cáo từ học sinh`, body: `` }, userName);
            console.log("reportListener .....");
        });
    }
    Delete(id_list) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!id_list || id_list.length === 0)
                return;
            let firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            yield firebase.deleteMultiDocument("form_request", id_list);
        });
    }
    ConsiderDeleting(id_list, executor, note) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!id_list || id_list.length === 0)
                return;
            let firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const newHistory = {
                time: new Date(),
                type: "consider_deleting",
                executor: executor,
                note: note
            };
            yield firebase.updateMultiDocument("form_request", id_list, {
                is_deleting: true,
                executor: executor,
                history: admin.firestore.FieldValue.arrayUnion(newHistory)
            });
        });
    }
    Processing(id_list, executor, note) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!id_list || id_list.length === 0)
                return;
            let firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const newHistory = {
                time: new Date(),
                type: "handled",
                executor: executor,
                note: note
            };
            yield firebase.updateMultiDocument("form_request", id_list, { is_handled: true, executor: executor, history: admin.firestore.FieldValue.arrayUnion(newHistory) });
            // firebase.update("form_request", id_list)
        });
    }
}
exports.FormRequestHandler = FormRequestHandler;
