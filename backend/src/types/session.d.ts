import "express-session";
declare module "express-session" {
  interface SessionData {
    adminId?: string;
    sessionVersion?: number;
    csrf?: string;
  }
}
