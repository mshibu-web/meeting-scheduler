import { z } from "zod";

const EMAIL_MESSAGE = "メールアドレスを正しく入力してください。";
const PASSWORD_MESSAGE = "パスワードを入力してください。";

export const loginSchema = z.object({
  email: z
    .string(EMAIL_MESSAGE)
    .trim()
    .max(254, EMAIL_MESSAGE)
    .pipe(z.email(EMAIL_MESSAGE)),
  password: z
    .string(PASSWORD_MESSAGE)
    .min(1, PASSWORD_MESSAGE)
    .max(200, "パスワードが長すぎます。"),
});
