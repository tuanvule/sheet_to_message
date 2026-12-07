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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const firebaseAdmin_1 = require("./function/firebaseAdmin");
const formRequestHandler_1 = require("./function/formRequestHandler");
const securityCheck_1 = require("./function/securityCheck");
const path_1 = __importDefault(require("path"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const account_1 = require("./function/account");
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const pushMessaging_1 = require("./function/pushMessaging");
let initPromise = null;
function ensureFirebaseInitialized() {
    if (!initPromise) {
        initPromise = (() => __awaiter(this, void 0, void 0, function* () {
            const rawConfig = process.env.FIREBASE_CONFIG_JSON;
            if (!rawConfig) {
                throw new Error("FIREBASE_CONFIG_JSON is not defined in environment variables.");
            }
            const key = JSON.parse(rawConfig);
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            yield firebase.initialize(key);
        }))().catch((err) => {
            initPromise = null;
            throw err;
        });
    }
    return initPromise;
}
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3092;
// --- Middleware Hệ Thống ---
app.use(express_1.default.json());
app.use(express_1.default.urlencoded({ extended: true }));
app.use((req, _res, next) => {
    if (req.body === undefined || req.body === null) {
        req.body = {};
    }
    next();
});
app.use('/api', (_req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        yield ensureFirebaseInitialized();
        next();
    }
    catch (err) {
        console.error("Firebase initialization failed:", err);
        res.status(500).json({ error: "Service initialization failed" });
    }
}));
app.use((0, cors_1.default)({
    origin: ["https://sheet-to-message.vercel.app", "http://127.0.0.1:5500", "https://csvcnhh.namanhishere.me", "http://127.0.0.1:8081"],
    credentials: true
}));
app.use((0, cookie_parser_1.default)());
app.use(express_1.default.static(path_1.default.join(__dirname, '../public')));
// Khởi tạo các instance xử lý chức năng
const formRequestHandler = new formRequestHandler_1.FormRequestHandler();
const securityCheck = new securityCheck_1.SecurityCheck();
const accountHandler = new account_1.AccountHandler();
const pushMessaging = new pushMessaging_1.PushMessaging();
// Middleware xác thực JWT
const JWTAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "No token provided" });
    }
    const token = authHeader.split(" ")[1];
    if (!token || token === "null" || token === "undefined") {
        return res.status(401).json({ error: "No token provided" });
    }
    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) {
        console.error("JWT_SECRET is not defined");
        return res.status(500).json({ error: "Internal Server Error" });
    }
    jsonwebtoken_1.default.verify(token, JWT_SECRET, (err, decoded) => {
        if (err)
            return res.status(403).json({ error: "Invalid token or token expired" });
        // ✅ Lưu user info vào res.locals để truyền tiếp dữ liệu
        res.locals.userState = decoded;
        next();
    });
};
// --- Page Routes ---
app.get('/', (req, res) => {
    res.sendFile(path_1.default.join(__dirname, '../public', 'index.html'));
});
app.get('/admin', (req, res) => {
    res.sendFile(path_1.default.join(__dirname, '../public', 'admin.html'));
});
app.get('/login', (req, res) => {
    res.sendFile(path_1.default.join(__dirname, '../public', 'login.html'));
});
app.get('/contact', (req, res) => {
    res.sendFile(path_1.default.join(__dirname, '../public', 'contact.html'));
});
// --- API Routes ---
app.get('/api/', (req, res) => {
    res.json({ message: "twt" });
});
app.post('/api/register-token', JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { token, type } = req.body;
    if (typeof token !== "string" || !token.trim() || typeof type !== "string" || !type.trim()) {
        return res.status(400).json({ message: "Invalid token or type" });
    }
    const userState = res.locals.userState;
    if (userState) {
        let firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
        yield firebase.createDocumentIfNotExists("client_token", {
            token: token.trim(),
            userName: userState.userName,
            type: type.trim()
        }, "token");
        res.json({ message: 'Token registered successfully' });
    }
    else {
        res.status(403).json({ message: "you need login a join with another user" });
    }
}));
app.get('/api/get-list-token', JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const userState = res.locals.userState;
    if (!userState || userState.role !== "admin") {
        return res.status(403).json({ message: "Forbidden" });
    }
    res.send("ok");
}));
app.post('/api/webhook/:userName', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userName = req.params.userName;
        let { type, info, formId } = req.body;
        if (!userName || !formId || !info) {
            return res.status(400).json({ error: "Missing required fields" });
        }
        if (securityCheck.containsHTML(JSON.stringify(req.body))) {
            res.sendStatus(403);
            return;
        }
        let firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
        const accounts = yield firebase.queryDocuments("User", ref => ref.where("userName", "==", userName));
        if (accounts.length === 0 || !accounts[0].forms.some(f => f.formId === formId)) {
            return res.status(404).json({ error: "User or form not found" });
        }
        yield firebase.createDocument("form_request", { submitData: info, userName, formId, is_handled: false, is_deleting: false, history: [] });
        const formInfo = accounts[0].forms.find(f => f.formId === formId);
        yield pushMessaging.update({ title: `Có báo cáo mới từ ${formInfo === null || formInfo === void 0 ? void 0 : formInfo.formName}`, body: `` }, userName);
        res.send("ok");
    }
    catch (err) {
        console.error("webhook request form unknown: ", err);
        res.status(500).json({ error: "Internal Server Error" });
    }
}));
app.get('/api/get-form-request', JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
        const userState = res.locals.userState;
        if (!(userState === null || userState === void 0 ? void 0 : userState.userId)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        const userAccount = yield firebase.getDocument("User", userState.userId);
        if (!userAccount) {
            return res.status(404).json({ message: "User not found" });
        }
        const forms = Array.isArray(userAccount.forms) ? userAccount.forms : [];
        let return_Data = {
            formConfig: forms,
            forms_request: {}
        };
        // Sử dụng Promise.all chạy song song tối ưu hiệu năng tốt hơn
        yield Promise.all(forms.map((_a) => __awaiter(void 0, [_a], void 0, function* ({ formId, formName }) {
            const requestData = yield firebase.queryDocuments("form_request", ref => ref.where("formId", "==", formId)
                .where("is_handled", "==", false));
            if (requestData && requestData.length > 0) {
                return_Data.forms_request[formName] = requestData;
            }
        })));
        res.json(return_Data);
    }
    catch (err) {
        console.error("Error at get-form-request:", err);
        res.status(500).json({ message: "Internal server error, cannot get form request" });
    }
}));
app.get('/api/get-handled-request', JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
        const userState = res.locals.userState;
        if (!(userState === null || userState === void 0 ? void 0 : userState.userId)) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        const userAccount = yield firebase.getDocument("User", userState.userId);
        if (!userAccount) {
            return res.status(404).json({ message: "User not found" });
        }
        const forms = Array.isArray(userAccount.forms) ? userAccount.forms : [];
        let return_Data = {
            formConfig: forms,
            forms_request: {}
        };
        yield Promise.all(forms.map((_a) => __awaiter(void 0, [_a], void 0, function* ({ formId, formName }) {
            const requestData = yield firebase.queryDocuments("form_request", ref => ref.where("formId", "==", formId)
                .where("is_handled", "==", true));
            if (requestData && requestData.length > 0) {
                return_Data.forms_request[formName] = requestData;
            }
        })));
        res.json(return_Data);
    }
    catch (err) {
        console.error("Error at get-handled-request:", err);
        res.status(500).json({ message: "Internal server error, cannot get form request" });
    }
}));
app.post("/api/processing_notify", JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userState = res.locals.userState;
        if (userState) {
            const { id_list, action_type, note } = req.body;
            if (!Array.isArray(id_list) || id_list.length === 0 || !id_list.every(id => typeof id === "string" && id.trim().length > 0)) {
                return res.status(400).json({ message: "Invalid id_list" });
            }
            const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
            const docs = yield Promise.all(id_list.map((id) => firebase.getDocument("form_request", id)));
            const ownedIds = docs
                .filter((doc) => Boolean(doc && doc.userName === userState.userName))
                .map(doc => doc.id);
            if (ownedIds.length !== id_list.length) {
                return res.status(403).json({ message: "Forbidden: cannot modify requests of another user" });
            }
            if (action_type === "handled") {
                yield formRequestHandler.Processing(ownedIds, userState.role === "member" ? userState.memberName : userState.userName, typeof note === "string" ? note : "");
            }
            else if (action_type === "delete") {
                yield formRequestHandler.Delete(ownedIds);
            }
            else {
                return res.status(400).json({ message: "Invalid action_type" });
            }
            res.status(200).json();
        }
        else {
            res.status(403).json({ message: "Bạn chưa có tài khoản" });
        }
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ message: "Internal server error" });
    }
}));
app.post('/api/refresh_token', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b;
    try {
        const refreshToken = ((_a = req.cookies) === null || _a === void 0 ? void 0 : _a.refreshToken) || ((_b = req.body) === null || _b === void 0 ? void 0 : _b.refreshToken);
        if (!refreshToken) {
            return res.status(401).json({ message: "Không tìm thấy Refresh Token" });
        }
        const JWT_SECRET = process.env.JWT_SECRET;
        const REFRESH_SECRET = process.env.REFRESH_SECRET;
        if (!(JWT_SECRET && REFRESH_SECRET))
            throw new Error("JWT_SECRET or REFRESH_SECRET is not defined in environment variables.");
        jsonwebtoken_1.default.verify(refreshToken, REFRESH_SECRET, (err, decoded) => {
            if (err) {
                return res.status(403).json({ message: "Refresh Token không hợp lệ hoặc đã hết hạn" });
            }
            const { isSuccess, userId, role, userName, memberName } = decoded;
            const accessToken = jsonwebtoken_1.default.sign({ isSuccess, userId, role, userName, memberName }, JWT_SECRET, { expiresIn: "1d" });
            return res.json({ accessToken });
        });
    }
    catch (error) {
        console.error("Lỗi Refresh Token:", error);
        res.status(500).json({ message: "Lỗi hệ thống" });
    }
}));
app.post('/api/login', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { email, password } = req.body;
        if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
            return res.status(400).json({
                status: { isSuccess: false, userId: "", role: "", userName: "", memberName: "" }
            });
        }
        let status = yield accountHandler.LoginAsAdmin(email.trim(), password);
        if (status.isSuccess) {
            const JWT_SECRET = process.env.JWT_SECRET;
            const REFRESH_SECRET = process.env.REFRESH_SECRET;
            if (!(JWT_SECRET && REFRESH_SECRET))
                throw new Error("JWT_SECRET or REFRESH_SECRET is not defined.");
            const accessToken = jsonwebtoken_1.default.sign(status, JWT_SECRET, { expiresIn: "1d" });
            const refreshToken = jsonwebtoken_1.default.sign(status, REFRESH_SECRET, { expiresIn: "7d" });
            res.cookie("refreshToken", refreshToken, {
                httpOnly: true,
                secure: true,
                sameSite: "strict",
                maxAge: 7 * 24 * 60 * 60 * 1000
            });
            res.json({ status, accessToken, refreshToken });
        }
        else {
            res.status(404).json({ status });
        }
    }
    catch (err) {
        console.error("Invalid login request: ", err);
        res.status(500).json({ error: "Internal Server Error" });
    }
}));
app.post('/api/login_as_member', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { joinCode, memberName } = req.body;
        if (typeof joinCode !== "string" || !joinCode.trim() || typeof memberName !== "string" || !memberName.trim()) {
            return res.status(400).json({
                status: { isSuccess: false, userId: "", role: "", userName: "", memberName: "" }
            });
        }
        let status = yield accountHandler.LoginAsMember(joinCode.trim(), memberName.trim());
        if (status.isSuccess) {
            const JWT_SECRET = process.env.JWT_SECRET;
            const REFRESH_SECRET = process.env.REFRESH_SECRET;
            if (!(JWT_SECRET && REFRESH_SECRET))
                throw new Error("JWT_SECRET or REFRESH_SECRET is not defined.");
            const accessToken = jsonwebtoken_1.default.sign(status, JWT_SECRET, { expiresIn: "1d" });
            const refreshToken = jsonwebtoken_1.default.sign(status, REFRESH_SECRET, { expiresIn: "7d" });
            res.cookie("refreshToken", refreshToken, {
                httpOnly: true,
                secure: true,
                sameSite: "strict",
                maxAge: 7 * 24 * 60 * 60 * 1000
            });
            res.json({ status, accessToken, refreshToken });
        }
        else {
            res.status(404).json({ status });
        }
    }
    catch (err) {
        console.error("Invalid login request: ", err);
        res.status(500).json({ error: "Internal Server Error" });
    }
}));
app.post('/api/logout', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: true,
        sameSite: "strict"
    });
    res.json({ message: "Logged out" });
}));
app.post('/api/signup', (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { userName, email, password } = req.body;
        if (typeof userName !== "string" || !userName.trim() || typeof email !== "string" || !email.trim() || typeof password !== "string" || password.length < 6) {
            return res.status(400).json({
                status: { isSuccess: false, userId: "", role: "", userName: "", memberName: "" },
                message: "Thông tin đăng ký không hợp lệ"
            });
        }
        const result = yield accountHandler.CreateAccount(userName.trim(), email.trim(), password);
        if (!result.created) {
            return res.status(409).json({
                status: { isSuccess: false, userId: "", role: "", userName: "", memberName: "" },
                message: result.reason
            });
        }
        const status = yield accountHandler.LoginAsAdmin(email.trim(), password);
        res.json({ status });
    }
    catch (err) {
        console.error("Invalid signup request: ", err);
        res.status(500).json({ error: "Internal Server Error" });
    }
}));
app.get('/api/verify_token', JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const useState = res.locals.userState;
        const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
        const userAccount = yield firebase.getDocument("User", useState.userId);
        res.json({ useState, joinCode: userAccount === null || userAccount === void 0 ? void 0 : userAccount.joinCode });
    }
    catch (err) {
        console.error("Invalid session state request: ", err);
        res.status(500).json({ error: "Internal Server Error" });
    }
}));
app.get('/api/get_account', JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const useState = res.locals.userState;
        if (useState.role === "member") {
            res.sendStatus(403);
            return;
        }
        const userId = res.locals.userState.userId;
        const account = yield accountHandler.GetAccount(userId);
        if (!account)
            return res.status(401).json({ message: "Cannot find account" });
        res.json(account);
    }
    catch (err) {
        console.error("Invalid session state request: ", err);
        res.status(500).json({ error: "Internal Server Error" });
    }
}));
app.get("/api/create_new_form", JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const userState = res.locals.userState;
    if (userState.role === "admin") {
        try {
            const response = yield accountHandler.CreateForm(userState.userId);
            res.json({ newForm: response });
        }
        catch (err) {
            res.status(500).json({ message: "Internal server error" });
        }
    }
    else {
        res.status(403).json({ message: "User must be owner to do this" });
    }
}));
app.post("/api/create_form_config/:id", (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const id = req.params.id;
        let { header, formId } = req.body;
        if (!id || !formId || !Array.isArray(header) || !header.every(h => typeof h === "string")) {
            return res.status(400).json({ message: "Invalid payload" });
        }
        const firebase = firebaseAdmin_1.FirebaseAdminControler.getInstance();
        const user = yield firebase.getDocument("User", id);
        if (!user || !user.forms.some(f => f.formId === formId)) {
            return res.status(404).json({ message: "User or form not found" });
        }
        yield accountHandler.CreateFormConfig(header, id, formId);
        res.status(200).json("success");
    }
    catch (err) {
        console.error("create_form_config error:", err);
        res.status(500).json({ message: "Internal server error" });
    }
}));
app.post("/api/save_form_config", JWTAuth, (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const userState = res.locals.userState;
        if (userState.role === "admin") {
            const { formId, changeData } = req.body;
            yield accountHandler.SaveFormConfig(userState.userId, formId, changeData);
            res.status(200).json();
        }
        else {
            res.status(403).json({ message: "User must be owner to do this" });
        }
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ message: "Internal server error" });
    }
}));
// --- Khởi tạo Dịch vụ Async và Start Server ---
if (!process.env.VERCEL) {
    (() => __awaiter(void 0, void 0, void 0, function* () {
        try {
            yield ensureFirebaseInitialized();
            console.log("Firebase controller initialized");
            // Lắng nghe cổng kết nối mạng của Server Express
            app.listen(PORT, () => {
                console.log(`Server running on port ${PORT} \n 127.0.0.1:${PORT}`);
            });
        }
        catch (error) {
            console.error('Initialization error:', error);
            process.exit(1);
        }
    }))();
}
exports.default = app;
// =========================================================================
// Giữ nguyên các phần code tạm thời chưa sử dụng (Commented Code Area)
// =========================================================================
//     /****bỏ qua****/
// Initialize Sheet Controller
// let sheetController = SheetController.getInstance();
// await sheetController.initialize({
//   keyFile: "key.json",
//   sheetID: "18TVGscW2Syp7fkB_uYE8Tx_GirQVGmaaj6hZ7-MCMH4"
// });
// console.log("Sheet controller initialized");
// let sheetData = await sheetController.getRawData("test");
// console.log(sheetData)
//     const emailService = EmailServices.getInstance();
//     emailService.initialize({
//       service: 'Hotmail',
//       user: '',
//       password: '' // Use app password for Gmail
//     });
//     // Send an email
//     async function sendWelcomeEmail(userEmail: string, userName: string) {
//       try {
//         await emailService.sendEmail({
//           to: userEmail,
//           subject: 'Welcome to Our Service',
//           text: `Hello ${userName}, welcome to our service!`,
//           html: `<h1>Welcome ${userName}!</h1><p>We're glad to have you with us.</p>`
//         });
//         console.log('Welcome email sent successfully');
//       } catch (error) {
//         console.error('Failed to send welcome email:', error);
//       }
//     }
// // Usage example
// sendWelcomeEmail('A@A.A', 'A');
