export function encodeCursor(createdAt: string | Date, id: string): string {
  const timestamp = typeof createdAt === "string" ? createdAt : createdAt.toISOString();
  const raw = `${timestamp}::${id}`;
  return Buffer.from(raw, "utf8").toString("base64");
}

export function decodeCursor(cursor: string): { createdAt: string; id: string } {
  const raw = Buffer.from(cursor, "base64").toString("utf8");
  const [createdAt, id] = raw.split("::");
  if (!createdAt || !id) {
    throw new Error("Invalid cursor");
  }
  return { createdAt, id };
}
