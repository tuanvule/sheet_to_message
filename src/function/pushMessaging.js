"use strict";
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
exports.PushMessaging = void 0;
const firebaseAdmin_1 = require("./firebaseAdmin");
// import * as admin from 'firebase-admin';
const expo_server_sdk_1 = require("expo-server-sdk");
let expoInstance = null;
function getExpoClient() {
    if (!expoInstance) {
        expoInstance = new expo_server_sdk_1.Expo({
            accessToken: process.env.EXPO_ACCESS_TOKEN,
        });
    }
    return expoInstance;
}
class PushMessaging {
    checkValidNotification(content) {
        return __awaiter(this, void 0, void 0, function* () {
        });
    }
    update(content, userName) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            let firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            // 1. Lấy token một lần và phân loại
            const tokenDocs = yield firebase.queryDocuments("client_token", ref => ref.where("userName", "==", userName));
            const tokenCollection = tokenDocs;
            // SỬA LỖI: Filter đúng loại token
            const firebase_token = tokenCollection.filter(item => item.type === "firebase").map(item => item.token);
            const expo_token = tokenCollection.filter(item => item.type === "expo").map(item => item.token);
            // 2. Lấy số lượng tin chưa đọc bằng count()
            const unreadCount = yield firebase.countDocuments("form_request", ref => ref.where("userName", "==", userName).where("is_handled", "==", false));
            console.log("unreadCount:" + `${unreadCount}`);
            const expo = getExpoClient();
            // 3. Chuẩn bị tin nhắn cho Expo
            const messages = expo_token
                .filter(token => expo_server_sdk_1.Expo.isExpoPushToken(token))
                .map(token => ({
                to: token,
                sound: 'default',
                title: content.title,
                body: content.body,
                data: { unreadCount },
                badge: unreadCount,
                priority: 'high',
                channelId: 'default',
            }));
            // 4. Gửi qua Expo SDK
            if (messages.length > 0 && expo_token.length > 0) {
                const chunks = expo.chunkPushNotifications(messages);
                for (let chunk of chunks) {
                    try {
                        const ticketChunk = yield expo.sendPushNotificationsAsync(chunk);
                        console.log("sendNotification ........");
                        // Tạo một mảng chứa các Promise xóa token để chạy song song
                        const deletePromises = [];
                        for (let i = 0; i < ticketChunk.length; i++) {
                            const ticket = ticketChunk[i];
                            // Kiểm tra nếu ticket báo lỗi
                            if (ticket.status === 'error') {
                                console.error(`Lỗi gửi đến token: ${chunk[i].to}. Lỗi: ${ticket.message}`);
                                // Nếu lỗi là do thiết bị không còn đăng ký (DeviceNotRegistered)
                                if (((_a = ticket.details) === null || _a === void 0 ? void 0 : _a.error) === 'DeviceNotRegistered') {
                                    const invalidToken = chunk[i].to;
                                    const invalidClientToken = tokenCollection.find(item => item.token === invalidToken);
                                    if (invalidClientToken) {
                                        deletePromises.push(invalidClientToken.id);
                                    }
                                    console.log(`🧹 Đang xóa token chết: ${invalidToken}`);
                                    // Xóa khỏi collection client_token trong Firebase
                                }
                            }
                        }
                        if (deletePromises.length > 0) {
                            yield firebase.deleteMultiDocument("client_token", deletePromises);
                        }
                    }
                    catch (error) {
                        console.error("Lỗi hệ thống khi gửi/xóa token:", error);
                    }
                }
            }
            // 5. Gửi qua Firebase (FCM)
            if (firebase_token.length > 0) {
                let payload = {
                    title: content.title,
                    body: content.body,
                    unreadCount: unreadCount
                };
                yield firebase.sendNotification(payload, firebase_token);
            }
        });
    }
}
exports.PushMessaging = PushMessaging;
