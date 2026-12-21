import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

// Ignore obsolete keys in settings saved by earlier versions.
export const annotationValuesSchema = z.object({
  chat: z.boolean().default(true),
  file: z.boolean().default(true),
  markdown: z.boolean().default(true),
});
export type AnnotationValues = z.infer<typeof annotationValuesSchema>;
export type AnnotationKind = keyof AnnotationValues;
export const annotationLabels: Record<AnnotationKind, string> = { chat: "聊天选区", file: "文件与只读代码", markdown: "Markdown 预览" };
export const preferences = defineSettings({ id: "annotation-kinds", scope: "host", version: 1, schema: annotationValuesSchema });
