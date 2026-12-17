import Recorder from "../scripts/acceptance/recorder.mjs";

// Lỗi mặc định có thể in URL vé, DOM và nội dung của hội thoại.
export default class SafeReporter {
  onBegin() {
    if (process.env.OMNI_REPORT_RUN) this.recorder = new Recorder();
  }
  ran = 0;
  skipped = 0;

  printsToStdio() { return true; }
  onStdOut() {}
  onStdErr() {}
  onError(error) {
    console.error(error.message?.match(/OMNI_[A-Z_]+/)?.[0] ?? "AWS_SETUP_ERROR");
  }
  onStepBegin(test, result, step) {
    if (step.category === "test.step" && step.title === "TELEGRAM_READY") {
      console.log("TELEGRAM_READY — gửi mã thử đã chọn từ chat thử ngay bây giờ.");
    }
  }
  onTestEnd(test, result) {
    if (!test.title.startsWith(process.env.OMNI_AWS_CASE + " ")) return;
    this.recorder?.onTestEnd(test, result);
    if (result.status === "skipped") this.skipped++;
    else this.ran++;
    const failure = result.steps.find(s => s.error && s.category === "test.step");
    const line = result.errors[0]?.location?.line;
    console.log(test.title, result.status, result.duration, "ms", failure?.title ?? "", line ? "L" + line : "");
  }
  onEnd(result) {
    if (process.argv.includes("--list")) return;
    const recorded = this.recorder?.finish(this.ran ? result : { status: "failed" }, "http");
    if (recorded) return recorded;
    if (result.status !== "passed") return console.log("AWS", result.status);
    if (!this.ran) {
      console.log("Chưa chạy ca AWS nào.");
      return { status: "failed" };
    }
    console.log("Playwright AWS", this.ran, "đã chạy,", this.skipped, "chưa kiểm chứng.");
  }
}
