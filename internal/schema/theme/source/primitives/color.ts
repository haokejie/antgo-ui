// Primitive contract: recognized color syntax only; invalid input is an error.
// FastColor otherwise silently turns an unrecognized string into black.
import { FastColor as BaseColor } from '../../../../colorengine/color.mjs';
import names from '../../../../colorengine/names.json';
import formats from './formats.json';

const hexPattern = new RegExp(formats.hex);
const functionalPattern = new RegExp(formats.functional);

export class FastColor extends BaseColor {
  constructor(input) {
    if (typeof input === 'string') {
      const value = input.trim();
      const hex = hexPattern.test(value);
      const functional = functionalPattern.test(value);
      if (!hex && !functional && !Object.hasOwn(names, value.toLowerCase())) {
        throw new Error(`theme: unsupported color ${value}`);
      }
    }
    super(input);
  }
}
