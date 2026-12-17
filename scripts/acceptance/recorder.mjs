import { saveResults } from "./store.mjs";

// Chỉ lưu các trường đã duyệt. Không chuyển DOM, lỗi gốc, URL hay stdout vào báo cáo.
export default class Recorder {
  results = [];

  onTestEnd(test, result) {
    this.results.push({ title: test.title, status: result.status, duration: result.duration });
  }

  onEnd(result) {
    return this.finish(result, "local-e2e");
  }

  finish(result, mode) {
    try {
      saveResults(process.env.OMNI_REPORT_RUN, mode, {
        status: result.status, results: this.results,
      }, process.env.OMNI_MANIFEST);
    } catch {
      console.error("OMNI_REPORT_WRITE_FAILED");
      return { status: "failed" };
    }
  }
}
