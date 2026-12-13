// lib/supabase.ts
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!, // cần key có quyền "service role" để ghi file
  {
    global: {
      // no-store: Next lưu đệm mọi lần đọc, kể cả ở route force-dynamic.
      // Thời hạn: các lần ghi xếp hàng (lib/exclusive.ts), một lần treo sẽ chặn
      // tất cả.
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        }),
    },
  }
);

export async function loadTransactions(bucket: string, filePath: string) {
  const { data, error } = await supabase.storage
    .from(bucket)
    .download(filePath);

  if (error) {
    if (error.message.includes("not found")) {
      return { transactions: [] }; // chưa có file thì khởi tạo
    }
    throw error;
  }

  const text = await data.text();
  return JSON.parse(text);
}

export async function saveTransactions(
  data: any,
  bucket: string,
  filePath: string
) {
  const { error } = await supabase.storage
    .from(bucket)
    .upload(filePath, JSON.stringify(data), {
      upsert: true,
      contentType: "application/json",
      cacheControl: "0", // mặc định là một giờ, sẽ đọc phải trạng thái cũ
    });
  if (error) throw error;
}
