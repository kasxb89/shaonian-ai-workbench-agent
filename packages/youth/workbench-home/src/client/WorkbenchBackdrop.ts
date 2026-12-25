/** Bottom-most looping backdrop: a starry 少年 AI sky behind every shell surface. */

const BACKDROP_MARKUP = `<div class="wb-bd-sky"></div>
<div class="wb-bd-nebula wb-bd-neb-a"></div>
<div class="wb-bd-nebula wb-bd-neb-b"></div>
<div class="wb-bd-moon"></div>
<div class="wb-bd-stars wb-bd-stars-a" style="box-shadow: 1835px 419px 0 0 rgba(255,255,255,0.95), 193px 280px 0 0 rgba(255,255,255,0.85), 638px 189px 0 0 rgba(255,255,255,0.95), 172px 373px 0 0 rgba(255,255,255,0.95), 531px 16px 0 0 rgba(255,255,255,0.65), 933px 433px 0 0 rgba(255,255,255,0.85), 506px 217px 0 0 rgba(255,255,255,0.95), 424px 297px 0 0 rgba(255,255,255,0.65), 1448px 369px 0 0 rgba(255,255,255,0.65), 406px 481px 0 0 rgba(255,255,255,0.85), 1221px 204px 0 0 rgba(255,255,255,0.65), 506px 309px 0 0 rgba(255,255,255,0.95), 1789px 520px 0 0 rgba(255,255,255,0.95), 1064px 318px 0 0 rgba(255,255,255,0.85), 1740px 19px 0 0 rgba(255,255,255,0.65), 153px 70px 0 0 rgba(255,255,255,0.95), 686px 333px 0 0 rgba(255,255,255,0.85), 1088px 135px 0 0 rgba(255,255,255,0.65), 1542px 321px 0 0 rgba(255,255,255,0.85), 716px 520px 0 0 rgba(255,255,255,0.65), 1656px 285px 0 0 rgba(255,255,255,0.85), 321px 80px 0 0 rgba(255,255,255,0.95);"></div>
<div class="wb-bd-stars wb-bd-stars-b" style="box-shadow: 1224px 330px 0 0 rgba(255,255,255,0.75), 1802px 56px 0 0 rgba(255,233,196,0.8), 928px 588px 0 0 rgba(255,255,255,0.75), 1545px 579px 0 0 rgba(255,255,255,0.75), 1750px 386px 0 0 rgba(199,210,255,0.85), 870px 272px 0 0 rgba(255,255,255,0.75), 451px 546px 0 0 rgba(199,210,255,0.85), 1445px 592px 0 0 rgba(255,255,255,0.75), 1467px 40px 0 0 rgba(255,233,196,0.8), 540px 133px 0 0 rgba(255,255,255,0.75), 350px 554px 0 0 rgba(255,255,255,0.75), 787px 335px 0 0 rgba(255,233,196,0.8), 1277px 520px 0 0 rgba(255,255,255,0.75), 217px 427px 0 0 rgba(199,210,255,0.85), 318px 111px 0 0 rgba(255,255,255,0.75), 242px 149px 0 0 rgba(255,233,196,0.8), 1611px 533px 0 0 rgba(199,210,255,0.85), 1161px 257px 0 0 rgba(255,255,255,0.75), 1580px 480px 0 0 rgba(199,210,255,0.85), 1803px 74px 0 0 rgba(255,255,255,0.75), 687px 357px 0 0 rgba(255,233,196,0.8), 1632px 344px 0 0 rgba(255,233,196,0.8);"></div>
<div class="wb-bd-stars wb-bd-stars-c" style="box-shadow: 1241px 115px 0 0 rgba(255,255,255,0.95), 519px 335px 0 0 rgba(190,205,255,0.95), 782px 183px 0 0 rgba(255,194,227,0.85), 1478px 230px 0 0 rgba(217,255,53,0.85), 791px 411px 0 0 rgba(190,205,255,0.95), 451px 333px 0 0 rgba(190,205,255,0.95), 1684px 287px 0 0 rgba(255,194,227,0.85), 1380px 67px 0 0 rgba(217,255,53,0.85), 778px 87px 0 0 rgba(255,194,227,0.85);"></div>
<div class="wb-bd-shoot wb-bd-shoot-a"></div>
<div class="wb-bd-shoot wb-bd-shoot-b"></div>
<div class="wb-bd-aurora wb-bd-aurora-a"></div>
<div class="wb-bd-aurora wb-bd-aurora-b"></div>
<div class="wb-bd-aurora wb-bd-aurora-c"></div>
<div class="wb-bd-horizon"></div>
<div class="wb-bd-dome"></div>
<div class="wb-bd-core">
  <span class="wb-bd-core-halo"></span>
  <svg class="wb-bd-core-mark" viewBox="0 0 36 36" aria-hidden="true">
    <path fill="#987aff" d="M18 0C20 13 23 16 36 18C23 20 20 23 18 36C16 23 13 20 0 18C13 16 16 13 18 0Z" />
    <path fill="#d8ff32" d="M18 0C20 13 23 16 36 18C30 19 26 20 23 23L18 18Z" />
  </svg>
  <span class="wb-bd-orbit wb-bd-orbit-a"><i></i></span>
  <span class="wb-bd-orbit wb-bd-orbit-b"><i></i></span>
</div>
<div class="wb-bd-rocket">
  <svg viewBox="0 0 46 20" aria-hidden="true">
    <path class="wb-bd-flame" d="M12 10 L1 5.2 L5.5 10 L1 14.8 Z" fill="#d9ff35" />
    <path d="M14 6.4 L5.5 0.8 L18 4.6 Z" fill="#e5489b" />
    <path d="M14 13.6 L5.5 19.2 L18 15.4 Z" fill="#8b74ff" />
    <path d="M12 10 C 18 3.6, 30 3, 40 10 C 30 17, 18 16.4, 12 10 Z" fill="#f4f6ff" />
    <path d="M34 6.2 C 36.4 7.2, 38.6 8.6, 40 10 C 38.6 11.4, 36.4 12.8, 34 13.8 C 35.6 11.4, 35.6 8.6, 34 6.2 Z" fill="#b9c5ff" />
    <circle cx="25" cy="10" r="3.7" fill="#7c5cff" />
    <circle cx="23.9" cy="9.1" r="1.15" fill="#dfe6ff" />
  </svg>
</div>`

/**
 * Create the decorative backdrop element mounted at the bottom of the document.
 * @returns Detached element ready to prepend to document.body.
 */
export function createWorkbenchBackdrop(): HTMLDivElement {
  const backdrop = document.createElement('div')
  backdrop.className = 'wb-backdrop'
  backdrop.setAttribute('aria-hidden', 'true')
  backdrop.innerHTML = BACKDROP_MARKUP
  return backdrop
}
