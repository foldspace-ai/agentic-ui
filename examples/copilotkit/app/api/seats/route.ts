/** The first answer to each card, under its tool call's id. In memory here: keep it in your database, with the user it belongs to. */
const answers = new Map<string, Promise<{ confirmed: boolean }>>();

export async function POST(req: Request) {
  const { id, add, confirmed } = await req.json();
  if (typeof id !== "string" || typeof confirmed !== "boolean") return new Response("id and confirmed are missing", { status: 400 });
  if (!Number.isInteger(add) || add < 1) return new Response("add must be a whole number above 0", { status: 400 });
  // A second answer (the chat was opened again meanwhile) changes nothing: it waits for the first one and gets it back.
  if (!answers.has(id)) answers.set(id, save(add, confirmed));
  try {
    return Response.json(await answers.get(id));
  } catch {
    answers.delete(id); // not saved: the user can answer again
    return new Response("not saved", { status: 500 });
  }
}

async function save(add: number, confirmed: boolean) {
  if (confirmed) {
    // Your change here: check who is asking, then add the seats.
  }
  return { confirmed };
}
