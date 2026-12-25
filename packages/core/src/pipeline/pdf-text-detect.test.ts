import { describe, expect, it } from 'vitest';
import { isLegibleText } from './pdf-text-detect.js';

describe('isLegibleText', () => {
	it('rejects the noise of an old OCR layer', () => {
		// Embedded text of a 1948 Project Blue Book scan whose page image is perfectly readable.
		const noise =
			"/L tr f / ./ r i~':~ t - F':!.:;, t ~ rc: ·H~ F 3 : ·o rt:1 of C~ • z.·. : . r ~villB , a. 11 , 11J- • t :o. ,,~,·- r+- ~ ..... .. .";
		expect(isLegibleText(noise)).toBe(false);
	});

	it.each([
		'Request you check for information regarding jet aircraft or reports of fires in the vicinity of Cartersville.',
		'Die Beobachtung dauerte am 9. Januar 1948 etwa 30 Sekunden (Quelle: Bericht Nr. 121).',
		'目撃者は青い光が南へ移動するのを見たと述べた。',
	])('accepts readable text: %s', (text) => {
		expect(isLegibleText(text)).toBe(true);
	});
});
