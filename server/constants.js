export const APP_NAME = "宿夜柜";

export const DEMO_PASSWORD = "suye2026";

export const SESSION_COOKIE = "suye_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ORDER_TTL_MS = 2 * 60 * 60 * 1000;

export const STUDENT_SIGNUP_BALANCE_CENTS = 3000;
export const LOW_STOCK_DEFAULT = 5;
export const RESTOCK_TARGET = 10;

export const CATEGORIES = ["饮料", "零食", "速食", "日用品"];

export const FEEDBACK_TYPES = [
  { value: "out_of_stock", label: "缺货" },
  { value: "jam", label: "卡货 / 柜门未弹开" },
  { value: "other", label: "其他问题" },
];
