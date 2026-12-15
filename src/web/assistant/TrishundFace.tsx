/**
 * The assistant's face: the logo's elephant head, the same mark as in the header.
 *
 * Responsibility: one round picture at the launcher's and the panel's size. Boundary: decoration
 * only (empty alt); the words around it ("Trishund · Online") carry the meaning.
 */
import type { ReactElement } from 'react';
import { BRAND_MARK } from '../../core/product.js';

export function TrishundFace(): ReactElement {
  return <img className="trishund-face" src={BRAND_MARK} width="40" height="40" alt="" />;
}
