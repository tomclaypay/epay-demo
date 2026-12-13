// Mỗi route được Next đóng gói riêng nên hàng đợi phải nằm trên globalThis.
const shared = globalThis as { epayDemoQueue?: Promise<unknown> };

/**
 * Chạy lần lượt các đoạn đọc, sửa, ghi transactions.json và account.json.
 * Không gọi ePay trong này: một lần chờ ePay sẽ chặn mọi lệnh khác.
 *
 * ponytail: chỉ có tác dụng trong một tiến trình. Chạy nhiều bản cùng lúc thì
 * cần bảng Supabase (cách 3 trong spec).
 */
export function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = (shared.epayDemoQueue ?? Promise.resolve()).then(job);
  shared.epayDemoQueue = run.catch(() => {});
  return run;
}
