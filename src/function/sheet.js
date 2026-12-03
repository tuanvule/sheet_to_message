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
exports.SheetController = void 0;
const googleapis_1 = require("googleapis");
class SheetController {
    constructor() {
        this.sheets = null; // Will be initialized later
        this.sheetID = "";
        this.initialized = false;
    }
    static getInstance() {
        if (!SheetController.instance) {
            SheetController.instance = new SheetController();
        }
        return SheetController.instance;
    }
    initialize(config) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.initialized)
                return; // Already initialized
            if (!config)
                throw new Error("Missing config for Sheet Controller initialization");
            this.sheetID = config.sheetID;
            // Auth for Google
            const auth = new googleapis_1.google.auth.GoogleAuth({
                keyFile: config.keyFile,
                scopes: ["https://www.googleapis.com/auth/spreadsheets"],
            });
            const client = yield auth.getClient();
            this.sheets = googleapis_1.google.sheets({ version: 'v4', auth: client });
            this.initialized = true;
        });
    }
    getRawData(sheetName) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.initialized)
                throw new Error("SheetController not initialized. Call initialize() first.");
            try {
                const response = yield this.sheets.spreadsheets.values.get({
                    spreadsheetId: this.sheetID,
                    range: sheetName,
                });
                return response.data.values;
            }
            catch (error) {
                console.error("Error fetching sheet data:", error);
                throw error;
            }
        });
    }
}
exports.SheetController = SheetController;
