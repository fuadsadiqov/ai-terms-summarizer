import test from 'node:test';
import assert from 'node:assert/strict';
import { detector, fixture } from './helpers.js';

const EULA = `END USER LICENSE AGREEMENT. By installing the software you agree to be bound by this agreement.
We grant you a non-exclusive, revocable license to use the software on one device. You shall not copy, modify or sublicense it.
The software is provided "as is" without warranty of any kind. In no event shall the company be liable for any damages or losses.
You will indemnify the company against claims by third parties arising from your breach of this agreement.
We may terminate this agreement without notice. Upon termination you must destroy all copies.
This agreement is governed by the laws of Delaware and disputes are settled by binding arbitration; you waive any class action.
All copyright and intellectual property rights remain with the licensor. Subscription fees renew automatically and payments are not refundable.
We collect personal information with your consent and share it with third parties as described in the privacy policy, and you acknowledge that
we may change the features of the software at any time and that continued use after such a change means that you accept the changed version of it.`;

const AZ = `İSTİFADƏÇİ RAZILAŞMASI. Saytdan istifadə etməklə siz bu razılaşmanın şərtlərini qəbul edirsiniz.
İstifadəçi öz hesabının təhlükəsizliyinə görə məsuliyyət daşıyır. Şirkət xidmətin fasiləsiz işləməsinə zəmanət vermir və dəymiş ziyana görə məsuliyyət daşımır.
Şirkət hesabı xəbərdarlıq etmədən dayandıra və ya ləğv edə bilər. Ödənişlər geri qaytarılmır, abunəlik hər ay avtomatik yenilənir.
Fərdi məlumatlarınız razılığınız əsasında toplanır və üçüncü şəxslərə ötürülə bilər. Saytdakı materialların müəllif hüquqları şirkətə məxsusdur.
Mübahisələr Azərbaycan Respublikasının qanunvericiliyinə uyğun olaraq məhkəmə qaydasında həll edilir. Tərəflər öhdəliklərini yerinə yetirməlidirlər.
Razılaşma pozulduqda şirkət zərərin ödənilməsini tələb edə bilər. Bu şərtlər istənilən vaxt dəyişdirilə bilər və dəyişikliklər saytda dərc edildiyi gündən qüvvəyə minir.`;

const NEWS = `<h1>City opens new bridge</h1>${'<p>The city opened a new bridge over the river on Monday after three years of work. Drivers will save ten minutes, the mayor said, and buses will run every quarter of an hour. Payment for parking near the bridge starts next month.</p>'.repeat(20)}`;

const FOOTER = '<footer><a href="/terms">Terms of Service</a> <a href="/privacy">Privacy Policy</a> <a href="/about">About</a></footer>';

test('a page that is an agreement is found once, with its title and without menus', () => {
  const { found } = detector(fixture('github-terms.html'), 'https://docs.example.com/site-policy/terms');
  assert.equal(found.length, 1);
  assert.equal(found[0].kind, 'text');
  assert.equal(found[0].title, 'GitHub Terms of Service');
  const text = found[0].getText();
  assert.match(text, /Limitation of Liability/);
  assert.match(text, /Governing Law/i);
  assert.doesNotMatch(text, /Sidebar item|Pricing\b.*Home|tracking/);
});

test('an agreement in an unnamed page is still found', () => {
  const { found } = detector(`<title>Acme</title><div><p>${EULA.replace('END USER LICENSE AGREEMENT. ', '')}</p></div>`);
  assert.equal(found.length, 1);
});

for (const [name, box] of [
  ['a text box', `<label>License agreement</label><textarea readonly>${EULA}</textarea>`],
  ['a dialog', `<div role="dialog" aria-label="License agreement"><div>${EULA}</div><button>I accept</button></div>`],
  ['a scrolling box', `<h3>End User License Agreement</h3><div style="height:200px;overflow:auto"><p>${EULA}</p></div>`],
  ['a box named by its class', `<div class="eula-text"><h4>Before you install</h4><p>${EULA}</p></div>`],
]) {
  test(`an agreement in ${name} is found on a page about something else`, () => {
    const { found } = detector(`<title>Download</title>${NEWS}${box}${FOOTER}`);
    assert.equal(found.length, 1);
    assert.match(found[0].getText(), /binding arbitration/);
    assert.doesNotMatch(found[0].getText(), /new bridge/);
  });
}

test('an Azerbaijani agreement is found, capital İ included', () => {
  const { found } = detector(`<title>Mağaza</title><h1>İSTİFADƏÇİ RAZILAŞMASI</h1><div>${AZ}</div>`);
  assert.equal(found.length, 1);
  assert.equal(found[0].title, 'İSTİFADƏÇİ RAZILAŞMASI');
});

test('consent links in a sign-up form are found', () => {
  const { found } = detector(`<title>Sign up</title><form><input name="email"><label><input type="checkbox">
    I agree to the <a href="/legal/terms#top">Terms of Service</a> and <a href="https://acme.example/privacy">Privacy Policy</a></label>
    <a href="/help">Help</a></form>${FOOTER}`);
  assert.deepEqual(
    Array.from(found, (f) => [f.kind, f.title, f.url]),
    [
      ['link', 'Terms of Service', 'https://example.com/legal/terms'],
      ['link', 'Privacy Policy', 'https://acme.example/privacy'],
    ],
  );
});

for (const [language, html] of [
  ['Azerbaijani', '<label><input type="checkbox"> <a href="/s">İstifadəçi razılaşması</a>nı oxudum və qəbul edirəm</label>'],
  ['Azerbaijani (one word)', '<p>Davam etməklə <a href="/s">şərtlər</a>lə razılaşırsınız</p>'],
  ['Turkish', '<label><input type="checkbox"> <a href="/s">Kullanım Koşulları</a>nı okudum, kabul ediyorum</label>'],
  ['Russian', '<label><input type="checkbox"> Я принимаю <a href="/s">условия пользовательского соглашения</a></label>'],
  ['German', '<label><input type="checkbox"> Ich akzeptiere die <a href="/s">Allgemeinen Geschäftsbedingungen (AGB)</a></label>'],
  ['Spanish', '<label><input type="checkbox"> He leído y acepto los <a href="/s">términos y condiciones</a></label>'],
  ['French', '<label><input type="checkbox"> J’accepte les <a href="/s">conditions d’utilisation</a></label>'],
]) {
  test(`consent links are found in ${language}`, () => {
    assert.equal(detector(html).found.length, 1);
  });
}

for (const [name, html, url] of [
  ['a news page with footer links', NEWS + FOOTER],
  ['a cookie banner', `${NEWS}<div>By clicking Accept you agree to our use of cookies. <a href="/privacy">Privacy Policy</a></div>`],
  ['a news story about terms of service', `<title>App changes its terms of service</title><h1>App changes its terms of service</h1>${'<p>The company said on Friday that people can now post longer videos. Critics were not impressed, and many said they would leave for another app by the end of the year.</p>'.repeat(12)}`],
  ['an empty page', '<title>x</title>'],
  ['a link that is no web address', '<p>I agree to the <a href="javascript:void(0)">Terms of Service</a></p>'],
]) {
  test(`nothing is found on ${name}`, () => {
    assert.deepEqual(Array.from(detector(html, url).found, (f) => f.title), []);
  });
}
