export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "AppError";
    this.status = status;
  }
}

export const badRequest = (message) => new AppError(400, message);
export const unauthorized = (message = "请先登录后再操作") => new AppError(401, message);
export const forbidden = (message = "当前账号没有这个权限") => new AppError(403, message);
export const notFound = (message = "内容不存在") => new AppError(404, message);
export const conflict = (message) => new AppError(409, message);
