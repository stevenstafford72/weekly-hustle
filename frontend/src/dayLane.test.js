import { describe, expect, it, vi } from "vitest";
import { HUSTLE_COLORS } from "./hustleColor";
import { addShift, addedMessage, newJobPayload, shiftPayload, validateNewJob } from "./dayLane";

describe("shiftPayload", () => {
  it("puts the shift on the lane's day with the chosen hours", () => {
    expect(shiftPayload({ jobId: "4", dateStr: "2026-12-18", startMin: 17 * 60, length: 240 })).toEqual({
      job_id: 4,
      shift_date: "2026-12-18",
      start_time: "17:00",
      end_time: "21:00",
      planned_minutes: 240,
      status: "planned",
    });
  });

  it("keeps a 10 PM to 2 AM shift at 4h on the day it started", () => {
    const payload = shiftPayload({ jobId: 1, dateStr: "2026-12-18", startMin: 22 * 60, length: 240 });
    expect(payload.shift_date).toBe("2026-12-18");
    expect(payload.start_time).toBe("22:00");
    expect(payload.end_time).toBe("02:00");
    expect(payload.planned_minutes).toBe(240);
  });
});

describe("validateNewJob", () => {
  it("needs a name", () => {
    expect(validateNewJob({ name: "   ", rate: "" })).toMatch(/name/);
  });

  it("allows a blank pay", () => {
    expect(validateNewJob({ name: "Valet", rate: "" })).toBe("");
  });

  it("rejects a negative or non-numeric pay", () => {
    expect(validateNewJob({ name: "Valet", rate: "-1" })).toMatch(/0 or more/);
    expect(validateNewJob({ name: "Valet", rate: "abc" })).toMatch(/0 or more/);
  });

  it("accepts zero", () => {
    expect(validateNewJob({ name: "Valet", rate: "0" })).toBe("");
  });
});

describe("newJobPayload", () => {
  it("trims the name and turns the pay into a number", () => {
    const job = newJobPayload({ name: "  Valet ", payType: "hourly", rate: "18.5", jobs: [] });
    expect(job).toMatchObject({ name: "Valet", pay_type: "hourly", hourly_rate: 18.5, gets_tips: false, notes: "" });
  });

  it("sends no rate when it was left blank", () => {
    expect(newJobPayload({ name: "Valet", payType: "hourly", rate: "", jobs: [] }).hourly_rate).toBeNull();
  });

  it("picks the next free color for an hourly job and Plain for a salary job", () => {
    const jobs = [{ color: HUSTLE_COLORS[0].value }];
    expect(newJobPayload({ name: "A", payType: "per_gig", rate: "", jobs }).color).toBe(HUSTLE_COLORS[1].value);
    expect(newJobPayload({ name: "B", payType: "salary", rate: "", jobs }).color).toBeNull();
  });
});

describe("addedMessage", () => {
  it("names the job and the hours", () => {
    expect(addedMessage("Sams Club", 17 * 60, 240)).toBe("Sams Club, 5:00 PM – 9:00 PM");
  });
});

describe("addShift", () => {
  const base = { jobs: [], dateStr: "2026-12-18", startMin: 540, length: 480 };

  it("adds a shift for an existing job without creating a job", async () => {
    const onCreateJob = vi.fn();
    const onCreateShift = vi.fn().mockResolvedValue({ id: 9 });

    const result = await addShift({ ...base, existingJob: { id: 3, name: "Sams Club" }, onCreateJob, onCreateShift });

    expect(onCreateJob).not.toHaveBeenCalled();
    expect(onCreateShift.mock.calls[0][0]).toMatchObject({ job_id: 3, shift_date: "2026-12-18" });
    expect(result.shift).toEqual({ id: 9 });
  });

  it("creates a new job first, then the shift for it", async () => {
    const onCreateJob = vi.fn().mockResolvedValue({ id: 7, name: "Valet" });
    const onCreateShift = vi.fn().mockResolvedValue({ id: 9 });

    const result = await addShift({
      ...base,
      draft: { name: "Valet", payType: "hourly", rate: "15" },
      onCreateJob,
      onCreateShift,
    });

    expect(onCreateJob).toHaveBeenCalledOnce();
    expect(onCreateShift.mock.calls[0][0].job_id).toBe(7);
    expect(result.job.id).toBe(7);
  });

  it("reports the new job right away, so a retry after a failed shift does not create it twice", async () => {
    const onCreateJob = vi.fn().mockResolvedValue({ id: 7, name: "Valet" });
    const onCreateShift = vi.fn().mockRejectedValueOnce(new Error("Request failed: 500")).mockResolvedValue({ id: 9 });
    const onJobCreated = vi.fn();
    const draft = { name: "Valet", payType: "hourly", rate: "" };

    await expect(addShift({ ...base, draft, onCreateJob, onCreateShift, onJobCreated })).rejects.toThrow("500");
    expect(onJobCreated).toHaveBeenCalledWith({ id: 7, name: "Valet" });

    await addShift({ ...base, existingJob: onJobCreated.mock.calls[0][0], draft, onCreateJob, onCreateShift });
    expect(onCreateJob).toHaveBeenCalledOnce();
    expect(onCreateShift).toHaveBeenCalledTimes(2);
  });

  it("lets the error through when the job cannot be saved, and saves no shift", async () => {
    const onCreateJob = vi.fn().mockRejectedValue(new Error("Request failed: 422"));
    const onCreateShift = vi.fn();

    await expect(
      addShift({ ...base, draft: { name: "Valet", payType: "hourly", rate: "" }, onCreateJob, onCreateShift }),
    ).rejects.toThrow("422");
    expect(onCreateShift).not.toHaveBeenCalled();
  });
});
