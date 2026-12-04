import { describe, expect, it } from "vitest"
import { freeHoursOnDay, slotStarts, timeProblem } from "../src/services/scheduling"
import { atBusinessHour } from "../src/utils/time"

const now = atBusinessHour("2030-01-06", 9) // a Sunday, 09:00 Israel time
const at = (day: string, hour: number, minute = 0) => new Date(atBusinessHour(day, hour).getTime() + minute * 60000)

describe("timeProblem", () => {
  it.each([
    ["ok", at("2030-01-07", 10), 1, null],
    ["not on the hour", at("2030-01-07", 10, 30), 1, /on the hour/],
    ["less than an hour ahead", at("2030-01-06", 9), 1, /one hour ahead/],
    ["friday", at("2030-01-11", 10), 1, /Fridays/],
    ["saturday", at("2030-01-12", 10), 1, /Fridays/],
    ["before opening", at("2030-01-07", 7), 1, /between/],
    ["runs past closing", at("2030-01-07", 21), 2, /between/],
    ["too far ahead", at("2030-06-07", 10), 1, /up to 90 days/],
  ])("%s", (_name, start, hours, expected) => {
    const problem = timeProblem(start, hours, now)
    if (expected === null) expect(problem).toBeNull()
    else expect(problem).toMatch(expected)
  })

  it("uses the workshop time zone, not the server's", () => {
    // 08:00 in Jerusalem is 06:00 UTC in winter
    expect(atBusinessHour("2030-01-07", 8).toISOString()).toBe("2030-01-07T06:00:00.000Z")
  })
})

describe("freeHoursOnDay", () => {
  const day = "2030-01-07"
  const busyAt = (...hours: number[]) => new Set(hours.map((h) => atBusinessHour(day, h).getTime()))

  it("offers an hour while any mechanic is free", () => {
    const busy = new Map([["a", busyAt(10)]])
    expect(freeHoursOnDay(day, 1, ["a", "b"], busy, now)).toContain(10)
  })

  it("removes hours when every mechanic is busy, including overlap with longer jobs", () => {
    const busy = new Map([
      ["a", busyAt(10)],
      ["b", busyAt(11)],
    ])
    const free = freeHoursOnDay(day, 2, ["a", "b"], busy, now)
    expect(free).toContain(9) // 9-11: b is free
    expect(free).not.toContain(10) // 10-12: a busy at 10, b busy at 11
    expect(free).toContain(11) // 11-13: a is free
    expect(free.at(-1)).toBe(20) // a 2-hour job must end by 22:00
  })

  it("slotStarts covers each hour", () => {
    expect(slotStarts(atBusinessHour(day, 10), 3).map((d) => d.getTime() - atBusinessHour(day, 10).getTime())).toEqual([
      0, 3600000, 7200000,
    ])
  })
})
