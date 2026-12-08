// Voz automática (versión 1.2.2): el texto en español pasa a fonemas como los de eSpeak.
import { describe, expect, it } from 'vitest';
import { PIPER_PHONEME_IDS, lengthScale, phonemesToIds } from './piper';
import { normalizeSpanish, numberToWords, splitSentences, textToPhonemes, wordToPhonemes } from './spanish-g2p';

describe('español a fonemas', () => {
  it('acentúa según las reglas (llana, aguda, tilde)', () => {
    expect(wordToPhonemes('casa')).toBe('kˈasa');
    expect(wordToPhonemes('reloj')).toBe('relˈox');
    expect(wordToPhonemes('canción')).toBe('kansjˈon');
    expect(wordToPhonemes('árbol')).toBe('ˈaɾβol');
    expect(wordToPhonemes('país')).toBe('paˈis');
    expect(wordToPhonemes('estoy')).toBe('estˈoi');
  });

  it('sonidos del español de México', () => {
    expect(wordToPhonemes('hola')).toBe('ˈola');
    expect(wordToPhonemes('perro')).toBe('pˈero');
    expect(wordToPhonemes('pero')).toBe('peɾo');
    expect(wordToPhonemes('ratón')).toBe('ratˈon');
    expect(wordToPhonemes('cielo')).toBe('sjˈelo');
    expect(wordToPhonemes('llave')).toBe('ʝˈaβe');
    expect(wordToPhonemes('nada')).toBe('nˈaða');
    expect(wordToPhonemes('tengo')).toBe('tˈeŋɡo');
    expect(wordToPhonemes('guerra')).toBe('ɡˈera');
    expect(wordToPhonemes('agua')).toBe('ˈaɣwa');
    expect(wordToPhonemes('queso')).toBe('kˈeso');
    expect(wordToPhonemes('gente')).toBe('xˈente');
    expect(wordToPhonemes('mucho')).toBe('mˈutʃo');
    expect(wordToPhonemes('niño')).toBe('nˈiɲo');
    expect(wordToPhonemes('México')).toBe('mˈexiko');
    expect(wordToPhonemes('bueno')).toBe('bwˈeno');
  });

  it('escribe los números y símbolos con letra', () => {
    expect(numberToWords(21)).toBe('veintiuno');
    expect(numberToWords(45)).toBe('cuarenta y cinco');
    expect(numberToWords(100)).toBe('cien');
    expect(numberToWords(101)).toBe('ciento uno');
    expect(numberToWords(2026)).toBe('dos mil veintiséis');
    expect(numberToWords(21000)).toBe('veintiún mil');
    expect(numberToWords(1500000)).toBe('un millón quinientos mil');
    expect(normalizeSpanish('¡Cuesta $25 y 10% menos!')).toBe('Cuesta veinticinco pesos y diez por ciento menos!');
  });

  it('frases completas con su puntuación', () => {
    expect(textToPhonemes('Hola, ¿cómo estás?')).toBe('ˈola, kˈomo estˈas?');
    expect(textToPhonemes('a b c')).toBe(`${wordToPhonemes('a')}, ${wordToPhonemes('be')}, ${wordToPhonemes('ce')}`);
    expect(textToPhonemes('pan y vino')).toBe(`${wordToPhonemes('pan')} ${wordToPhonemes('y')} ${wordToPhonemes('vino')}`);
    expect(splitSentences('Uno. Dos! Tres?')).toEqual(['Uno.', 'Dos!', 'Tres?']);
  });

  it('pasa los fonemas a los ids de la voz', () => {
    expect(PIPER_PHONEME_IDS.size).toBe(154);
    expect(PIPER_PHONEME_IDS.get('a')).toBe(14);
    expect(phonemesToIds('ˈa')).toEqual([1, 0, 120, 0, 14, 0, 2]);
    expect(lengthScale(1)).toBe(1);
    expect(lengthScale(2)).toBe(0.5);
  });
});
