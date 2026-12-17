import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prospectingPhoneChoices, prospectingWhatsappHref } from '../src/lib/whatsapp.ts';

describe('prospecting WhatsApp link', () => {
  it('uses one selected Cameroon number and encodes the edited message', () => {
    assert.equal(prospectingWhatsappHref('699 000 001', 'Bonjour !'), 'https://wa.me/237699000001?text=Bonjour%20!');
    assert.equal(prospectingWhatsappHref('+237 674 000 002', 'Salut\nÀ bientôt'), 'https://wa.me/237674000002?text=Salut%0A%C3%80%20bient%C3%B4t');
    assert.equal(prospectingWhatsappHref('0033 612 345 678', 'Bonjour'), 'https://wa.me/33612345678?text=Bonjour');
  });

  it('rejects multiple, malformed and empty inputs instead of combining numbers', () => {
    for (const phone of ['699000001 674000002', '699000001/674000002', '123', '+237 699 000 001 poste 2', '']) {
      assert.equal(prospectingWhatsappHref(phone, 'Bonjour'), null);
    }
    assert.equal(prospectingWhatsappHref('699000001', '  '), null);
  });

  it('offers only individually recognizable source numbers', () => {
    assert.deepEqual(prospectingPhoneChoices('699000001 674000002'), ['699000001', '674000002']);
    assert.deepEqual(prospectingPhoneChoices('+237 699 000 001 / 674000002'), ['+237 699 000 001', '674000002']);
    assert.deepEqual(prospectingPhoneChoices('+33 699000001'), ['+33 699000001']);
    assert.deepEqual(prospectingPhoneChoices('699 000 001 674 000 002'), []);
  });
});
