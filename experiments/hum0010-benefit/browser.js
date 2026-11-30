"use strict";
(async()=>{
  const $=id=>document.getElementById(id), names={cemal:"Cemal",participant_b:"Diğer katılımcı"};
  const labels={wait_hours:"bekleme süresi",unpaid_hours:"ücretsiz katılım",offered_pay:"ücret teklifi",privacy_choice:"mahremiyet tercihi",person_confirmed:"kişinin değerlendirmesi",access:"erişim"};
  const flags={still_excluded:"Hâlâ dışarıda kalıyor",access_unknown:"Erişim bilinmiyor",access_lost:"Erişimini kaybetti",longer_wait:"Bekleme arttı",unpaid_work_increased:"Ücretsiz emek yükü arttı",pay_reduced:"Ücret teklifi azaldı",privacy_choice_missing:"Mahremiyet tercihi korunmuyor",affected_person_followup_required:"Kişinin değerlendirmesi gerekli"};
  const display=v=>v===null?"Bilinmiyor":typeof v==="boolean"?(v?"Evet":"Hayır"):String(v);
  try{
    async function get(url){const r=await fetch(url);if(!r.ok)throw Error("Veri yüklenemedi");return r.json();}
    const [scene,data]=await Promise.all([get("scene.json"),get("../../data/universe.json")]);
    const story=data.stories.find(s=>s.id===scene.story_id);if(!story)throw Error("Hikâye bulunamadı");
    $("opening").textContent=scene.opening.tr;
    $("plan").replaceChildren(...scene.plans.map(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=p.title.tr;return o;}));
    function render(){
      const plan=scene.plans.find(p=>p.id===$("plan").value),r=HCUBenefit.compare(scene.baseline,plan);
      $("time").textContent=scene.baseline.reviewer_minutes+" → "+plan.reviewer_minutes+" dakika. Değişim: "+r.reviewer_minutes_delta+" dakika.";
      $("rows").replaceChildren();$("concerns").replaceChildren();
      for(const row of r.people){
        const tr=document.createElement("tr"),th=document.createElement("th");th.scope="row";th.textContent=names[row.id]||row.id;tr.append(th);
        for(const key of ["access","wait_hours","unpaid_hours","offered_pay","privacy_choice"]){const td=document.createElement("td");td.textContent=display(row.before[key])+" → "+display(row.after[key]);tr.append(td);}
        $("rows").append(tr);
        const li=document.createElement("li");li.textContent=(names[row.id]||row.id)+": "+[...row.concerns.map(k=>flags[k]||k),...row.unknown.map(k=>"Bilinmeyen: "+(labels[k]||k))].join("; ");
        if(!row.concerns.length&&!row.unknown.length)li.textContent+="bu ölçütlerde açık uyarı yok; gerçek fayda kanıtlanmış değildir.";
        $("concerns").append(li);
      }
      $("status").textContent=plan.title.tr+" inceleniyor. Kurgu karşılaştırması; insan incelemesi gerekli.";
    }
    $("plan").disabled=false;$("plan").addEventListener("change",render);render();
    for(const c of story.observer_choices){const b=document.createElement("button");b.type="button";b.textContent=c.labels.tr;b.style.margin="8px";b.addEventListener("click",()=>{const p=HCUObserverEngine.normalize(HCUObserverEngine.add(HCUObserverEngine.BASELINE,c.effects));$("profile").textContent="Yalnız önizleme: HUMAN "+p.HUMAN+" · LIGHT "+p.LIGHT+" · DARK "+p.DARK+" = 100. Kayıt yazılmadı.";});$("choices").append(b);}
    const titles=["Yerleşik bilim","Gerçek mühendislik","Yorum","Felsefe","İnanç ve kültürel anlam","Bilim kurgu"];
    Object.values(scene.epistemic_layers).forEach((value,i)=>{const p=document.createElement("p");p.textContent=titles[i]+": "+value;$("layers").append(p);});
  }catch(error){$("status").textContent="Deney yüklenemedi. Sayfayı yenileyebilirsin. Henüz karşılaştırma yapılmadı.";}
})();
