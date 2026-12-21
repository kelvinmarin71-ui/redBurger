// Keep the supplied JPEG intact. The outline follows its 960 × 1280 coordinates.
// The square viewBox aligns his eyes with the second pose during dish selection.
export function portrait(id: string, className: string) {
  return `<svg class="${className}" viewBox="-36 65 1020 1020" aria-hidden="true">
    <defs>
      <clipPath id="${id}">
        <path d="M346 323
          Q321 272 340 252 L349 251 L347 238
          C337 222 346 213 346 179 Q346 167 356 150
          C371 100 361 111 434 80 Q456 72 515 83
          C530 85 537 96 565 111 Q576 116 593 166
          C601 194 591 194 597 215 L596 235
          C620 222 629 269 616 295 Q599 328 590 328
          Q607 336 609 360 L614 375 Q581 367 577 350
          L572 370 L596 393 Q606 394 612 401
          C735 446 741 445 785 528 Q807 592 839 645
          Q835 654 821 660 Q839 725 850 754
          C875 850 850 894 855 974 L852 1010 L860 1090
          H732 L738 1065 Q743 1035 772 1010
          C796 986 757 897 749 852 L742 783
          Q715 729 708 706 L697 767 Q707 798 699 810
          C720 896 703 909 688 933 L691 949 L709 1047 L704 1090
          H245 Q251 1020 264 980 C200 907 219 802 266 713
          L264 675 Q248 705 228 700
          Q187 745 127 749 Q89 751 82 715 L84 690
          C75 621 111 606 142 570 L143 562 L171 532
          Q190 494 216 470 L233 413
          C249 389 256 364 266 352 L277 344
          Q280 336 289 333 Q318 319 327 323 Z"/>
      </clipPath>
    </defs>
    <image href="/assets/chef-original.jpg" width="960" height="1280" clip-path="url(#${id})"/>
  </svg>`
}
