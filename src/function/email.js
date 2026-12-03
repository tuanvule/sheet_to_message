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
exports.EmailServices = void 0;
const nodemailer_1 = __importDefault(require("nodemailer"));
class EmailServices {
    constructor() {
        this.transporter = null;
        this.fromEmail = '';
    }
    static getInstance() {
        if (!EmailServices.instance) {
            EmailServices.instance = new EmailServices();
        }
        return EmailServices.instance;
    }
    initialize(config) {
        try {
            this.transporter = nodemailer_1.default.createTransport({
                service: config.service,
                auth: {
                    user: config.user,
                    pass: config.password
                }
            });
            this.fromEmail = config.user;
            console.log('Email service initialized successfully');
        }
        catch (error) {
            console.error('Failed to initialize email service:', error);
            throw error;
        }
    }
    sendEmail(options) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.transporter) {
                console.error('Email service not initialized');
                return false;
            }
            const mailOptions = {
                from: this.fromEmail,
                to: options.to,
                subject: options.subject,
                text: options.text,
                html: options.html
            };
            try {
                const info = yield this.transporter.sendMail(mailOptions);
                console.log('Email sent:', info.response);
                return true;
            }
            catch (error) {
                console.error('Error sending email:', error);
                return false;
            }
        });
    }
}
exports.EmailServices = EmailServices;
