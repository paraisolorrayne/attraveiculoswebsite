/**
 * Fotos do storage do Supabase antigo que não chegaram ao /media.
 *
 * Na migração para a VPS, os arquivos do storage foram copiados para o /media
 * (ver url-legada.ts), mas das 320 fotos das galerias de 16 reviews
 * (blog-images/snapshots, 20 por post) só 52 estavam lá. As outras 268 não
 * existem mais em lugar nenhum: o projeto do Supabase foi apagado. Até
 * 04/12/2026 davam 500 (endereço do Supabase); depois da troca para o /media,
 * 404. Conferidas uma a uma no /media em 05/12/2026.
 *
 * O blog tira essas fotos das galerias (blog-api.ts, limparPost) e o
 * otimizador responde 410 para quem ainda pede o endereço antigo
 * (imagem-legada.ts).
 */
const NOMES = `
snapshot-1779460734873-oh34u6.jpg snapshot-1779460734898-g51aj1.jpg snapshot-1779460734914-jngre2.jpg
snapshot-1779460735002-biqtry.jpg snapshot-1779460735657-3lcgyk.jpg snapshot-1779460735708-656yxp.jpg
snapshot-1779460735745-nxc7yo.jpg snapshot-1779460735868-ex2r1k.jpg snapshot-1779460736246-lhfz9q.jpg
snapshot-1779460736311-ydv78t.jpg snapshot-1779460736325-pbrtqe.jpg snapshot-1779460736335-o6yghj.jpg
snapshot-1779460736913-nhyopu.jpg snapshot-1779460736992-a8oyzd.jpg snapshot-1779460737028-4qvcxe.jpg
snapshot-1779460737063-vzhenw.jpg snapshot-1780192821266-w44lhe.jpg snapshot-1780192821337-axv7ht.jpg
snapshot-1780192821387-1kpmmh.jpg snapshot-1780192821402-mtlmja.jpg snapshot-1780192822570-fyd62t.jpg
snapshot-1780192822591-4jzlll.jpg snapshot-1780192822604-i9qg6x.jpg snapshot-1780192822637-6feyry.jpg
snapshot-1780192824708-kw91jg.jpg snapshot-1780192825195-w5xvlt.jpg snapshot-1780192825218-npxt72.jpg
snapshot-1780192825258-tphxzh.jpg snapshot-1780192826742-79zr9q.jpg snapshot-1780192826769-klwi7t.jpg
snapshot-1780192826798-mqv6cy.jpg snapshot-1780192826807-t7lhy3.jpg snapshot-1780365695312-1ma23g.jpg
snapshot-1780365695946-we201f.jpg snapshot-1780365695968-375jsz.jpg snapshot-1780365695989-x2j11u.jpg
snapshot-1780365696027-2zw0vx.jpg snapshot-1780365696586-7chtuw.jpg snapshot-1780365696618-cpg3rh.jpg
snapshot-1780365696893-5yf4vl.jpg snapshot-1780365697392-jme7mg.jpg snapshot-1780365698060-gf8bib.jpg
snapshot-1780365698082-ck2q4x.jpg snapshot-1780365698196-uziy6o.jpg snapshot-1780365698213-y8epxt.jpg
snapshot-1780365699663-s7j4eb.jpg snapshot-1780365699679-udkja5.jpg snapshot-1780365699696-3umanz.jpg
snapshot-1780365699720-1x1paf.jpg snapshot-1780538447652-bsmiec.jpg snapshot-1780538449579-5fydix.jpg
snapshot-1780538449703-146jd4.jpg snapshot-1780538449886-ekdd56.jpg snapshot-1780538450020-r2m0cc.jpg
snapshot-1780538453593-knotjg.jpg snapshot-1780538453613-bo8y0a.jpg snapshot-1780538453633-cd6w9l.jpg
snapshot-1780538453643-h1la02.jpg snapshot-1780538454713-ufbldu.jpg snapshot-1780538454776-zkx4dz.jpg
snapshot-1780538454782-odsz7v.jpg snapshot-1780538454811-8vons2.jpg snapshot-1780538456759-zvmjbk.jpg
snapshot-1780538456804-z4d85g.jpg snapshot-1780538456931-3vy4zm.jpg snapshot-1780538457062-0dzb0e.jpg
snapshot-1781229652398-dt06lp.jpg snapshot-1781229652958-2xhpiv.jpg snapshot-1781229652988-of2r19.jpg
snapshot-1781229653010-4ttx0j.jpg snapshot-1781229653035-kkpf4u.jpg snapshot-1781229654174-sxuama.jpg
snapshot-1781229654190-5vp82l.jpg snapshot-1781229654201-lmmzuu.jpg snapshot-1781229654214-umseuz.jpg
snapshot-1781229655551-sa6dch.jpg snapshot-1781229655574-a6fnrk.jpg snapshot-1781229655591-zmm14l.jpg
snapshot-1781229655611-sb4p6t.jpg snapshot-1781229656407-uv66zx.jpg snapshot-1781229656428-u7d4l9.jpg
snapshot-1781229656500-p5zk22.jpg snapshot-1781229656521-asaz87.jpg snapshot-1781402454272-dbqhpn.jpg
snapshot-1781402454866-qd1gv9.jpg snapshot-1781402454877-kaamdv.jpg snapshot-1781402454932-zeqywe.jpg
snapshot-1781402454948-h9788n.jpg snapshot-1781402455548-oq5iiq.jpg snapshot-1781402455608-226xeb.jpg
snapshot-1781402455625-573j6v.jpg snapshot-1781402455639-iarzhg.jpg snapshot-1781402456344-djwjql.jpg
snapshot-1781402456666-hbo5k2.jpg snapshot-1781402456676-8qgnvz.jpg snapshot-1781402456711-xusls0.jpg
snapshot-1781402457053-7qfgew.jpg snapshot-1781402457113-46vtit.jpg snapshot-1781402457149-didf7b.jpg
snapshot-1781402457156-vbotpb.jpg snapshot-1781575246633-g33u70.jpg snapshot-1781575247939-c1ekn7.jpg
snapshot-1781575247983-h7mehe.jpg snapshot-1781575248023-r6w3ny.jpg snapshot-1781575248090-bqn7yo.jpg
snapshot-1781575248675-bzf93v.jpg snapshot-1781575248719-j92blz.jpg snapshot-1781575248770-rbcd07.jpg
snapshot-1781575248821-dted3d.jpg snapshot-1781575249435-aygm6o.jpg snapshot-1781575249464-ag3din.jpg
snapshot-1781575249484-uqd3z5.jpg snapshot-1781575249516-snh70f.jpg snapshot-1781575251709-22mk03.jpg
snapshot-1781575251784-tl69e2.jpg snapshot-1781575251801-g8z7ey.jpg snapshot-1781575251847-l7mv9q.jpg
snapshot-1781748090978-cl4516.jpg snapshot-1781748091736-kcen5h.jpg snapshot-1781748091984-b206q1.jpg
snapshot-1781748092001-3xrjrv.jpg snapshot-1781748092011-oz4ov0.jpg snapshot-1781748092658-rnnh2k.jpg
snapshot-1781748092671-bpd1g5.jpg snapshot-1781748092689-ajly24.jpg snapshot-1781748092722-havicn.jpg
snapshot-1781748093339-zhf7el.jpg snapshot-1781748093358-gjr983.jpg snapshot-1781748093382-hfmh06.jpg
snapshot-1781748093418-3izo1l.jpg snapshot-1781748093937-5a98vx.jpg snapshot-1781748093966-p0bkh6.jpg
snapshot-1781748093972-3emuro.jpg snapshot-1781748094056-cebfl0.jpg snapshot-1781920898852-8huyzo.jpg
snapshot-1781920900952-ugpdde.jpg snapshot-1781920900972-5fnzj2.jpg snapshot-1781920900994-8c8ith.jpg
snapshot-1781920901020-78ha6r.jpg snapshot-1781920901601-76h0n1.jpg snapshot-1781920901666-79ywcn.jpg
snapshot-1781920901681-cwf2xb.jpg snapshot-1781920901710-iygdcl.jpg snapshot-1781920902329-ucp2b9.jpg
snapshot-1781920902364-av6chl.jpg snapshot-1781920902421-9zo7il.jpg snapshot-1781920902444-lsugcf.jpg
snapshot-1781920902918-oz9pz2.jpg snapshot-1781920902984-sv2l0s.jpg snapshot-1781920903107-qw7nf0.jpg
snapshot-1781920903126-i2bks6.jpg snapshot-1782093649060-b82bt9.jpg snapshot-1782093649118-nkzj8n.jpg
snapshot-1782093649152-1jpdg4.jpg snapshot-1782093649588-kmhbc4.jpg snapshot-1782093649599-i8bez5.jpg
snapshot-1782093649619-zna977.jpg snapshot-1782093649629-a9e770.jpg snapshot-1782093649991-8ivjjz.jpg
snapshot-1782093650043-2wqpfy.jpg snapshot-1782093650052-m43pmm.jpg snapshot-1782093650059-rzikry.jpg
snapshot-1782093650363-krxlu0.jpg snapshot-1782093650389-47pim4.jpg snapshot-1782093650419-7n2ff1.jpg
snapshot-1782093650431-zvyc92.jpg snapshot-1783044045744-ap6vnr.jpg snapshot-1783044057917-vvupzh.jpg
snapshot-1783044057985-fimp6p.jpg snapshot-1783044058061-cmqdgm.jpg snapshot-1783044058078-0c6ogc.jpg
snapshot-1783044058475-30sqyu.jpg snapshot-1783044058509-1q8hi1.jpg snapshot-1783044058518-jpx0tm.jpg
snapshot-1783044058568-rqyyof.jpg snapshot-1783044059036-tifj3s.jpg snapshot-1783044059072-aeubzp.jpg
snapshot-1783044059144-qgfcmb.jpg snapshot-1783044059158-ufz3nj.jpg snapshot-1783044059657-crm7m7.jpg
snapshot-1783044059782-6avjuq.jpg snapshot-1783044059798-vvfhci.jpg snapshot-1783044059820-puk5iq.jpg
snapshot-1783908048758-nd0frs.jpg snapshot-1783908049263-u7nd7m.jpg snapshot-1783908049269-275slt.jpg
snapshot-1783908049282-wqspiq.jpg snapshot-1783908049307-c71qia.jpg snapshot-1783908049610-bj0a15.jpg
snapshot-1783908049624-ht3jy3.jpg snapshot-1783908049635-qyqj2e.jpg snapshot-1783908049642-lo7m4m.jpg
snapshot-1783908050121-7wsybv.jpg snapshot-1783908050125-lblq9q.jpg snapshot-1783908050135-54c7d1.jpg
snapshot-1783908050145-90i5bs.jpg snapshot-1783908050467-1flubs.jpg snapshot-1783908050475-17gk6b.jpg
snapshot-1783908050483-dxvtoz.jpg snapshot-1783908050488-zr5szw.jpg snapshot-1784080851970-2do6tp.jpg
snapshot-1784080852620-ap2y1g.jpg snapshot-1784080852652-cw8bc7.jpg snapshot-1784080852695-10xesi.jpg
snapshot-1784080852709-79k80o.jpg snapshot-1784080853101-e1vrxi.jpg snapshot-1784080853130-bk78rw.jpg
snapshot-1784080853184-l3oj6g.jpg snapshot-1784080853216-fj244i.jpg snapshot-1784080853628-t5nuj3.jpg
snapshot-1784080853665-cbul89.jpg snapshot-1784080853690-zi2woo.jpg snapshot-1784080853698-gyytu0.jpg
snapshot-1784080854043-wahqiw.jpg snapshot-1784080854073-nxtisf.jpg snapshot-1784080854098-71kocr.jpg
snapshot-1784080854134-rr8lhl.jpg snapshot-1784253644921-22vw05.jpg snapshot-1784253645396-vs6okn.jpg
snapshot-1784253645460-f2gh4s.jpg snapshot-1784253645476-g8vqqf.jpg snapshot-1784253645502-ys6pjk.jpg
snapshot-1784253645843-adqfnp.jpg snapshot-1784253645904-z6ruqd.jpg snapshot-1784253645929-qqrc3q.jpg
snapshot-1784253645974-yq99vk.jpg snapshot-1784253646351-2l1umz.jpg snapshot-1784253646390-g05pb4.jpg
snapshot-1784253646395-e4a9g7.jpg snapshot-1784253646419-e1in2w.jpg snapshot-1784253646826-jagrfj.jpg
snapshot-1784253646860-cun06v.jpg snapshot-1784253646867-xra1fn.jpg snapshot-1784253646873-7d9rof.jpg
snapshot-1784426445551-08tsir.jpg snapshot-1784426446147-aoh11b.jpg snapshot-1784426446300-hfs23m.jpg
snapshot-1784426446351-e52s74.jpg snapshot-1784426446364-g4noui.jpg snapshot-1784426446981-bbsfdn.jpg
snapshot-1784426447002-wx5g6u.jpg snapshot-1784426447026-mf048z.jpg snapshot-1784426447038-fpmg0b.jpg
snapshot-1784426447341-aqr22m.jpg snapshot-1784426447365-twc5pf.jpg snapshot-1784426447408-2d2w9r.jpg
snapshot-1784426447427-xla3h0.jpg snapshot-1784426447786-tm94lv.jpg snapshot-1784426447842-8ecdr1.jpg
snapshot-1784426447859-logahz.jpg snapshot-1784426447881-slkh17.jpg snapshot-1784599251542-4d748a.jpg
snapshot-1784599252063-ntmutk.jpg snapshot-1784599252100-vblebg.jpg snapshot-1784599252139-dosoyb.jpg
snapshot-1784599252175-8o6l88.jpg snapshot-1784599252870-42c2fs.jpg snapshot-1784599252885-g15fm3.jpg
snapshot-1784599252895-cekcll.jpg snapshot-1784599252905-g04z12.jpg snapshot-1784599253458-ykq4yf.jpg
snapshot-1784599253471-3s03s9.jpg snapshot-1784599253499-s0ol1v.jpg snapshot-1784599253531-qo19l3.jpg
snapshot-1784599254108-lnoc1s.jpg snapshot-1784599254138-d3mf2v.jpg snapshot-1784599254147-rw7229.jpg
snapshot-1784599254158-lkyipc.jpg
`
  .trim()
  .split(/\s+/)

export const FOTOS_PERDIDAS: ReadonlySet<string> = new Set(NOMES)

/** A foto (no /media ou no endereço antigo do Supabase) está entre as perdidas? */
export function fotoPerdida(url: string): boolean {
  const nome = url.match(/\/blog-images\/snapshots\/([^/?#]+)(?:[?#].*)?$/)?.[1]
  return nome !== undefined && FOTOS_PERDIDAS.has(nome)
}
