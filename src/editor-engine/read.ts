// Del lienzo al modelo: traduce lo que dejó un gesto a un parche del objeto.
import type { FabricObject, Textbox } from 'fabric';
import { scaleContent } from '../core/document/groups';
import type { DocumentObject, TextObject } from '../core/document/model';
import { frameToPatch, textEditPatch, type Frame } from './geometry';
import { isTextNode } from './convert';

export function nodeFrame(node: FabricObject): Frame {
  return {
    left: node.left,
    top: node.top,
    width: node.width,
    height: node.height,
    angle: node.angle,
    scaleX: node.scaleX,
    scaleY: node.scaleY,
  };
}

/**
 * Al escalar un texto se escala su letra, no su dibujo: se aplica aquí mismo para que
 * el lienzo vuelva a medir las líneas y el alto guardado sea el real.
 */
function bakeTextScale(node: Textbox, model: TextObject): Partial<TextObject> {
  const scale = Math.abs(node.scaleX);
  if (scale === 1) return {};
  const { fontSize, letterSpacing, strokeWidth, shadow } = scaleContent(model, scale, scale);
  const center = node.getCenterPoint();
  node.set({ fontSize, width: node.width * scale, scaleX: 1, scaleY: 1 });
  node.initDimensions();
  node.setPositionByOrigin(center, 'center', 'center');
  return { fontSize, letterSpacing, strokeWidth, shadow };
}

export function readNode(node: FabricObject, model: DocumentObject): Partial<DocumentObject> {
  if (model.type === 'text' && isTextNode(node)) {
    const content = bakeTextScale(node, model);
    return { ...content, ...frameToPatch(model, nodeFrame(node)) } as Partial<DocumentObject>;
  }
  return frameToPatch(model, nodeFrame(node));
}

export function readText(node: Textbox, model: TextObject): Partial<TextObject> | null {
  return textEditPatch(model, node.text, nodeFrame(node));
}
