# Hızlandık. Kimin hayatı kolaylaştı?

Tek haftalık deney: HUM-0010'daki insan faydası sorusunu, aynı kurgusal katılımcılar için iki tasarımın ayrı ayrı karşılaştırılabildiği çalışan bir terminal aracına dönüştürmek.

## Güncel durum — 29 Kasım 2026

Ana dal `ad1bd397cf11e29e5c861711c04408c551156d4c`. HUM-0011'in kanıt/yetki etkileşimi 23 Kasım'da [PR #61](https://github.com/human-centered-computing/human-centered-universe/pull/61) ile birleştirildi; [dağıtım başarılı](https://github.com/human-centered-computing/human-centered-universe/actions/runs/45138973272). Açık PR #62 dört dilli README çalışmasıdır. Bu paket yetki akışını veya dil çalışmasını tekrar etmez.

## Somut teslimat

- `scene.json`: Türkçe/İngilizce birinci şahıs açılışı, kaynak pinleri, iki plan, açık birimler, sentetik başlangıç durumu, 3D sahne belgesi ve altı bilgi katmanı.
- `compare.cjs`: kişi bazında farklar, dışlanma, ücretsiz emek yükü, mahremiyet tercihi ve bilinmeyenleri çıkarır. Eksik kişiyi rapordan düşürmeye izin vermez.
- `test.cjs`: 7 test; hız kazancının zararı örtmesini, eksik verinin sıfır sayılmasını ve kaynak kaymasını yakalar.

Depo kökünden, kurulum gerektirmeden:

```sh
node --test experiments/hum0010-benefit/test.cjs
node experiments/hum0010-benefit/compare.cjs
```

## Deneyin okur akışı

FIRST VIBRATION'ın on iki sütunu arasında iki planı açıyorum. Önce kurulun harcadığı zamanı, ardından her insanın hayatındaki değişimi inceliyorum. Bekleme, ücretsiz katılım zamanı, ücret teklifi, erişim ve mahremiyet tercihi aynı puanda eritilmiyor. İnsan anlatımı eksikse sonuç açık kalıyor.

| Karşılaştırma | Yalnız hız planı | Yapay zekâ destekli uzman incelemesi |
|---|---|---|
| Kurul zamanı, 90 dakikalık başlangıca göre | 10 dakika; 80 dakika daha az | 30 dakika; 60 dakika daha az |
| Cemal'in erişimi | Dışarıda kalıyor | Esnek, ücretli işe erişebiliyor |
| Diğer katılımcının ücretsiz katılım yükü | 4 saatten 10 saate çıkıyor | 4 saatten 2 saate iniyor |
| Açık bilgi | Mahremiyet tercihi ve kişinin değerlendirmesi eksik | Ücret teklifi ve kişinin değerlendirmesi eksik |

Tablodaki bütün sayılar **yalnız deney için uydurulmuş senaryo verisidir**. Gerçek pilot sonucu, tahmin, kanonik olayın ölçülmüş verisi veya nedensel fayda kanıtı değildir. İki planda da aynı kişiler ve aynı varsayımsal deneme dönemi kullanılır. Gerçek çalışmada önce dönem, ölçüm yöntemi ve ilgili insanların fayda tanımı birlikte belirlenmeli; başlangıç ve izlem verileri ayrı toplanmalıdır. Yanıtın gelmesi işe erişmek demek değildir; `wait_hours` yalnız yanıt bekleme süresidir.

## Sonucun sınırları

Araç her kişi için önceki ve sonraki değerleri, farkları, kaygıları ve bilinmeyenleri gösterir. `null` sıfır değildir. `person_confirmed` senaryodaki varsayımsal kişinin değerlendirmesidir; gerçek kullanıcı rızası veya editör onayı değildir.

Tek bir fayda puanı, otomatik kazanan veya uygulama onayı üretmez. Bütün çıktılarda `decision: human_review_required` kalır. Tam veri de tek başına meşru yetki veya doğrulanmış fayda sağlamaz. Bilinmeyenlerin tamamlanması, zararların incelenmesi ve etkilenen insanların değerlendirmesi gerekir. Gizli bir fayda eşiği veya evrensel insan değeri formülü yoktur.

## Kanon ve merkezler

HUM-0010 kaynak metni ile metadata blob kimlikleri sabitlenir; mevcut üç gözlemci anahtarı ve etkisi değiştirilmez. Terminal, mevcut motorla yalnız 100 toplamlı önizlemeler gösterir; gözlemci kaydı yazmaz. Planlar merkez seçimleriyle birebir eşlenmez: HUMAN, LIGHT ve DARK farklı sorularla her iki planı da inceleyebilir. Merkez yüzdeleri insan faydası, bilinç veya ahlak puanı değildir.

HUM-0011'in yaşayanların yetkisi ve olası yeni varlığın hakları sorusu açık kalır; bu paket o varlığı kapatma veya insanların kararlarını sınırlama yetkisi vermez.

## 3D ve bilgi katmanları

Sabit göz hizası; mevcut FIRST VIBRATION mekânında kurul zamanı, kişi bazında değişim ve bilinmeyenler üç veri paneli olarak açılır. Bunlar yeni merkez değildir. Yeni 3D varlık gerekmez. Metin arayüzü bütün bilgiyi sunmalıdır; renk, ses, hareket ve WebGL zorunlu tutulmaz. Bu teslimat terminal prototipidir; 3D render veya canlı okuyucu entegrasyonu yapılmaz.

`scene.json#epistemic_layers` alanı yerleşik bilim, gerçek mühendislik, yorum, felsefe, inanç/kültürel anlam ve bilimkurguyu ayrı tutar. Kuantum düşünce aktarımı ve biyolojik ortak bilinç doğrulanmış fizik veya tıp olarak sunulmaz. Göbekli Tepe mekânı esinlenmedir; arkeolojik yeniden yapım değildir. Fayda, bakım ve benlik tanımları tek bir kültüre veya inanca indirgenmez.

## Tamamlanma ölçütleri

- Aynı kişiler ve açık birimlerle iki plan çalışır; kişi çıkarılması reddedilir.
- Hız kazancı yanında dışlanma ve artan ücretsiz emek yükü görünür kalır.
- Bilinmeyenler sıfıra veya olumlu onaya dönüşmez.
- Gerçek fayda veya nedensellik kanıtı iddiası, tek puan ve otomatik karar üretilmez.
- Mevcut seçimler korunur; önizlemeler HUMAN + LIGHT + DARK = 100 verir.
- Kaynak pinleri, iki dilde açılış, altı bilgi katmanı ve on iki sütun bağlamı korunur.
- Testler ve terminal örneği geçer; kod GitHub'da incelenebilir olur.

AI-assisted Turkish draft and English AI translation; human review pending. License: CC-BY-SA-4.0.

## Tarayıcı sürümü — 30 Kasım 2026

Bu PR ile deney `experiments/hum0010-benefit/` adresine dağıtılır. Sayfada plan seçimi, kişi bazında tablo, açık kalan bilgiler ve kayıt yazmayan üç merkez önizlemesi vardır. Terminal ve tarayıcı aynı karşılaştırma çekirdeğini kullanır. Sayfa Türkçedir; kaynak sahnede TR/EN açılış bulunur. Bu ayrı bir deney sayfasıdır; ana okuyucunun hikâye sonu akışına eklenmemiştir. Gerçek katılımcı verisi veya gözlemci kaydı saklanmaz.
