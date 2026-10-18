// domain/drawingTypes.ts
// ⚠️ CORE DOMAIN TYPE — DO NOT MODIFY WITHOUT MIGRATION

export type Point = { x: number; y: number; t: number }; // t = timestamp ms

export type Stroke = {
  id: string;
  color: string;
  width: number;
  points: Point[];
};

export type DrawingPayload = {
  version: 1;
  canvas: { w: number; h: number; bg?: string };
  strokes: Stroke[];
  createdAt: number;
};
