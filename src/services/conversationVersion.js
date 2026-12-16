import { ApiError } from "./errors.js";

// API trả 0 cho bản ghi legacy. Giá trị sai kiểu không được coi là legacy.
export function conversationVersion(conv) {
  const version = conv?.version;
  if (version === undefined) return 0;
  return Number.isSafeInteger(version) && version >= 0 ? version : null;
}

// PATCH sẽ tăng thêm 1, nên MAX_SAFE_INTEGER chỉ còn dùng để so sánh.
export function isExpectedVersion(version) {
  return Number.isSafeInteger(version) && version >= 0 && version < Number.MAX_SAFE_INTEGER;
}

export function validatePatchPreconditions({ expectedVersion, assignedAgent, expectedAssignedAgent }) {
  if (!isExpectedVersion(expectedVersion)) {
    throw new ApiError(400, { error: "Phiên bản hội thoại không hợp lệ. Vui lòng tải lại hội thoại." });
  }
  if (assignedAgent === undefined && expectedAssignedAgent === undefined) return;
  if (typeof expectedAssignedAgent !== "string" || !expectedAssignedAgent.trim() || expectedAssignedAgent.length > 128) {
    throw new ApiError(400, { error: "Chưa xác định được người phụ trách. Vui lòng tải lại hội thoại." });
  }
}
