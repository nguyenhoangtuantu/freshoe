// server/utils/pgErrors.js
// Nhan dien loi Postgres "tam thoi" — client NEN retry, khong phai loi du lieu that.
//
// 40001 = serialization_failure (SSI, co che chinh cua isolationLevel Serializable)
// 40P01 = deadlock_detected (co the xay ra du van trong pham vi SSI khi nhieu transaction
//         cham nhau theo chu trinh — Postgres tai lieu ro: client PHAI retry ca 2 ma nay)
//
// [QUAN TRONG] Prisma 5.22 CHI boc mot so pattern write-conflict cu the thanh
// PrismaClientKnownRequestError { code: 'P2034' }. Da xac nhan qua log that tren Supabase:
// deadlock (40P01) duoi pgbouncer transaction-mode bi Prisma boc thanh
// PrismaClientUnknownRequestError — KHONG co code P2034 — nen phai tu doc SQLSTATE tho
// tu message. Xem tests/README.md muc "Deadlock khi chay tren Supabase".
const RETRYABLE_PG_CODES = ['40001', '40P01'];

function hasRetryablePgCode(err) {
  const msg = String((err && err.message) || '');
  return RETRYABLE_PG_CODES.some((code) => msg.includes('code: "' + code + '"'));
}

module.exports = { RETRYABLE_PG_CODES, hasRetryablePgCode };
