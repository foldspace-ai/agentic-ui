import { fixtures } from "../../src/components/file-upload/fixtures.ts";
import type { FileUploadProps } from "../../src/components/file-upload/types.ts";
import type { Example } from "./types.ts";

export const examples: Example<FileUploadProps>[] = [
  {
    id: "report",
    title: "Files for a report",
    when: "The agent can't go on without documents. Each file is checked when it is added, and goes to your server with real progress.",
    ask: "I want to report an incident",
    say: "Add the documents you have. I'll read them and fill in the report.",
    tryIt: "Add a few files (nothing leaves this page) and press the button to see what your app gets.",
    props: { data: fixtures.default },
  },
  {
    id: "template",
    title: "One file, with a template",
    when: "The file has to look a certain way. The user downloads the template, fills it in and drops it back.",
    ask: "Can you import our prices?",
    say: "Yes. Put them in this template and I'll read them.",
    props: { data: fixtures.template },
  },
  {
    id: "photos",
    title: "Photos of the damage",
    when: "The user stands next to the thing. A press opens the camera or the photo library.",
    ask: "The gate was hit by a truck",
    say: "I'm sorry to hear that. Can you take a few photos?",
    props: { data: fixtures.photo },
  },
  {
    id: "answered",
    title: "Already answered",
    when: "The user opens yesterday's chat again. Pass the answer your app saved, and one line says which files were added.",
    ask: "Which files did I send you?",
    say: "These two.",
    props: {
      data: fixtures.default,
      answer: { files: [{ id: "file_81", name: "site-photo-1.png", size: 2_100_000 }, { id: "file_82", name: "inspection.pdf", size: 8_400_000 }] },
    },
  },
];
