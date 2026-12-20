import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserById, setAuthUserActive } from "@/lib/repo";
import { jsonNoStore, requireAdmin } from "@/lib/auth-guards";

const schema = z.object({
  active: z.boolean(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a valid { active: boolean } status." },
      { status: 400 }
    );
  }

  try {
    const target = await getUserById(id);
    if (!target) {
      return NextResponse.json({ error: "Student account not found." }, { status: 404 });
    }
    if (target.role !== "student") {
      return NextResponse.json(
        { error: "Only student accounts can be enabled or disabled here." },
        { status: 403 }
      );
    }

    const updated = await setAuthUserActive(id, parsed.data.active);
    return jsonNoStore({
      ok: true,
      id,
      isActive: updated.isActive,
      bannedUntil: updated.bannedUntil,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update student account status.",
      },
      { status: 500 }
    );
  }
}
