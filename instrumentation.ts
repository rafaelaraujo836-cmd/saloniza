export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  if (process.env.VERCEL_ENV !== "production") return
  const { containOrphanBeforeAfter } = await import("./lib/orphan-media")
  try {
    const result = await containOrphanBeforeAfter()
    if (!result.skipped) console.info("orphan-media", JSON.stringify(result))
  } catch (error) {
    console.error("orphan-media", error instanceof Error ? error.message : "falha")
  }
}
