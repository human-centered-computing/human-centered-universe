# Yanıt geldikten sonra ne değişti?

HUM-0010 için tek haftalık teslimat: mevcut fayda karşılaştırmasını, katılımcı yanıtı ve düzeltmesiyle yeniden hesaplayan terminal prototipi.

## Güncel durum ve sınır

13 Aralık 2026 kontrolü: ana dal `b2985542f5b00248cd5305c5444567821c211b75`.
6 Aralık değişiklikleri hikâyelere proje kataloğu ve NextAgora bağlantıları ekledi.
PR #61 kanıt/yetki etkileşimini, PR #63 kişi bazında fayda karşılaştırmasını tamamladı.
Bu teslimat bunların yerine yeni bir hikâye veya ikinci bir karşılaştırıcı yazmaz;
mevcut karşılaştırıcının açık bıraktığı katılımcı geri dönüşünü işler.

- Kaynak: ../hum0010-benefit/scene.json; tam dosyanın Git blob SHA değeri sabitlenir.
- Çıktı: önceki rapor, sonraki rapor, her yanıtın ayrı raporu, kalan takip gereksinimleri.
- Üç merkez ve mevcut gözlemci seçenekleri aynen korunur. Yolculuk kaydı yazılmaz.
- Tarayıcı arayüzü, sunucu, kimlik doğrulama, gerçek veri toplama veya blokzincir bağlantısı bu prototipte bulunmaz.

## Çalıştırma

Depo kökünden, ek paket kurmadan:

```sh
node experiments/hum0010-followup/followup.cjs
node --test experiments/hum0010-followup/test.cjs
```

`replay(sceneText, ledger)` aynı girdiye aynı raporu üretir; kaynak dosyaya yazmaz.
`response.json` çalıştırılabilir örnektir. Tarihler anlatıya eklenmez; sıralama revizyonlarla tutulur.

## Sahne anı — Türkçe taslak

FIRST VIBRATION'ın on iki sütunu arasında üçüncü paneli açıyorum.
İşlem süresini gördüm. Cemal'in katılabildiğini de gördüm.
Ama diğer kişinin ücret hücresindeki boşluğu, kendi iyimserliğimle doldurmuşum.

Yanıt gelmeyince boşluğu boş bırakıyorum.

Sonraki kayıtta teklifin yüz yirmi kredi olduğunu okuyorum. Karşılaştırmayı yeniden
açıyorum; artık bilmediğim bir değer azalıyor. Yine de “fayda kanıtlandı” diyemiyorum.
Teklif edilen ücret, ödenen ücret değil. Bir yanıt da bütün planın onayı değil.

Bir düzeltme geliyor: “Teklifi kesin bir tutar gibi kaydetmeyin; anlaşma henüz açık.”
Yüz yirmiyi silerek geçmişi temizlemiyorum. Önceki kaydı yanında tutup güncel tutarı
yeniden bilinmiyor olarak gösteriyorum.

Kuantum düşünce ağının yankıları susmuyor. Ben bir yankıyı kanıt saymadan,
yanıtı verecek insana yer açıyorum.

## Örneğin beklenen akışı

| Revizyon | Olay | Ücret | Katılımcı yanıtı mevcut | Sonuç |
|---|---|---|---|---|
| 0 | Kaynak plan | bilinmiyor | hayır | insan incelemesi gerekli |
| 1 | Yanıt yok | bilinmiyor | hayır | değişiklik yok |
| 2 | Kurgusal katılımcı yanıtı | 120 kurgusal kredi | evet | otomatik plan onayı yok |
| 3 | Kurgusal düzeltme | yeniden bilinmiyor | evet | takip yeniden gerekli |

`person_confirmed`, bu örnekte kayda katılımcı yanıtının geldiğini gösteren mevcut
alandır. Tüm ölçümlerin doğruluğunu, rızayı, ücret ödemesini veya planın kabulünü
garanti etmez. Kimlik doğrulamasının yapıldığı anlamına gelmez.

## Kayıt sözleşmesi

Üst düzey alanlar yalnızca `schema`, `data_kind`, `scene_blob_sha`, `plan_id`, `events`.
Her olay `id`, `expected_revision`, `person_id`, `source`, `kind`, `changes` içerir.
Kaynak `kind: simulated_participant` ve kurgusal kayıt referansından oluşur.
`response` en az bir değişiklik taşır; `no_response` hiç değişiklik taşımaz.
Her değişiklik `field`, `expected_before`, `value` içerir.

İzinli alanlar: `access`, `wait_hours`, `unpaid_hours`, `offered_pay`,
`privacy_choice`, `person_confirmed`. İlk, beşinci ve altıncı alan boolean veya
`null`; diğerleri sonlu, sıfır veya pozitif sayı ya da `null` kabul eder.
`null` bilinmiyor demektir; sıfıra veya onaya dönüştürülmez.
Mevcut karşılaştırıcının birimleri kullanılır.

Tekrarlanan olay kimliği, yanlış revizyon, eski değer uyuşmazlığı, bilinmeyen
kişi/plan/alan ve geçersiz değerler reddedilir. Kaynakta herhangi bir bayt değişirse
dosya sabitlemesi yeniden gözden geçirilmeden çalışmaz.
Olaylar sıralıdır ve girdi değiştirilmez; bu, kalıcı veya değiştirilemez bir
defter değildir. Dosyanın tamamını değiştiren birinin geçmişi yeniden yazmasını
önlemez. `source.kind` bir simülasyon etiketi olup gerçek kişinin kimliğini kanıtlamaz.
AI çıktısı bu sözleşmede katılımcı yanıtı olarak kabul edilmez.

## Bilgi katmanları

| Katman | Bu teslimatta anlamı |
|---|---|
| Yerleşik bilim | Örnek gerçek araştırma verisi veya nedensel fayda kanıtı içermez; düşünce–kuantum etkisi doğrulanmış sayılmaz. |
| Gerçek mühendislik | Doğrulama, kaynak sabitleme, değişikliklerin yeniden oynatılması ve deterministik rapor hesaplama çalıştırılabilir kodla uygulanır. Gerçek katılımcı doğrulaması uygulanmaz. |
| Yorum | Yanıt ve itiraz olmadan raporun eksik kaldığı bu örneğin tasarım yorumudur; evrensel ölçüm aracı sunulmaz. |
| Felsefe | Bilmek, onaylamak ve başkası adına karar vermek arasındaki ayrım açık tutulur. |
| İnanç/kültürel anlam | Farklı gelenekler ve inançsızlık aynı açıklamada birleştirilmez. Sütunlar Göbekli Tepe'den esinlenen kurgusal mekândır; arkeolojik yeniden yapım değildir. |
| Bilim kurgu | FIRST VIBRATION ve kuantum düşünce ağı anlatı öğeleridir; kod kuantum donanımı veya biyolojik bilinç ağı çalıştırmaz. |

Mevcut 3D mekân korunur: 12 sütun, sabit göz hizası, yeni varlık yok.
Bu terminal teslimatında yeni 3D çizim yapılmaz.
HUMAN/LIGHT/DARK insan değeri veya fiziksel olasılık değil anlatı koordinatıdır;
mevcut seçeneklerin normalizasyonu 100 kalır.

## Bir haftalık kapsam ve kabul

İlk iki gün sözleşme ve örnek; sonraki iki gün yeniden oynatma ve doğrulama;
son günlerde hata durumları ve depo CI kontrolü. Yeni tarayıcı akışı sonraki iştir.

- Yanıt yokken bilinmeyenler ve rapor değişmez.
- Yanıt yalnız belirtilen kişiyi ve alanları günceller; katılımcı onayı otomatik üretilmez.
- Düzeltme yeni revizyondur; eski ve yeni rapor birlikte bulunur.
- Hiçbir revizyon planı kendiliğinden onaylamaz veya toplam insan değeri puanı üretmez.
- Kaynak sapması, çifte kayıt ve eski değerlerle yazma testleri geçer.
- Üç gözlemci seçeneği ve HUMAN + LIGHT + DARK = 100 testi geçer.

Editoryal durum: Türkçe sahne AI taslağıdır; insan incelemesi yapılmış sayılmaz.
Örnek yanıtlar tamamen kurgusaldır ve gerçek katılımcı görüşmesi yapılmamıştır.
