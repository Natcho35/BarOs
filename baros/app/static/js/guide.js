/* BarOS — js/guide.js (Ingress-Safe Relative Paths) */
(function (App) {
  "use strict";

  var addToShoppingList = App.addToShoppingList;
  var apiFetch = App.apiFetch;
  var compareTr = App.compareTr;
  var esc = App.esc;
  var formatNumber = App.formatNumber;
  var isInShoppingList = App.isInShoppingList;
  var normalizeSearchText = App.normalizeSearchText;
  var showToast = App.showToast;
  var state = App.state;
  var t = App.t;
  function L(tr, en) { return App.getLang() === "en" ? en : tr; }
  function isTurkeyName(name) {
    var low = String(name || "").toLowerCase();
    return low.indexOf("türkiye") !== -1 || low.indexOf("turkey") !== -1;
  }

  function renderGuideGtResults() {
    var wrap = document.getElementById("guideGtResults");
    if (!wrap || !state.bootstrap) return;
    var k = state.bootstrap.knowledge || {};
    var gtQ = normalizeSearchText((state.guideGtQuery || "").trim());
    var gtList = (k.gin_tonic_pairings || []).filter(function (p) {
      if (!gtQ) return true;
      return normalizeSearchText([p.gin, p.style, p.profile, p.tonic, p.garnish, p.note].join(" ")).indexOf(gtQ) !== -1;
    }).sort(function (a, b) { return compareTr(a.gin, b.gin); });
    var colTonic = esc(t("guideGtColTonic"));
    var colGarnish = esc(t("guideGtColGarnish"));
    var colChar = esc(L("Karakter", "Character"));
    var colBest = esc(L("En İyi Eşleşme", "Best Match"));
    var gtRows = gtList.map(function (p) {
      return (
        "<tr>" +
          "<td><strong>" + esc(p.gin) + "</strong>" + (p.style ? "<div class='inv-meta'>" + esc(p.style) + "</div>" : "") + "<div class='inv-meta'>" + esc(p.profile || "") + "</div></td>" +
          '<td data-label="' + colTonic + '">' + esc(p.tonic || "") + (p.note ? "<div class='inv-meta'>" + esc(p.note) + "</div>" : "") + "</td>" +
          '<td data-label="' + colGarnish + '">' + esc(p.garnish || "") + "</td>" +
        "</tr>"
      );
    }).join("");
    var tonicRows = (k.tonic_styles || []).slice().sort(function (a, b) {
      return compareTr(a.style, b.style);
    }).map(function (tRow) {
      return (
        "<tr>" +
          "<td><strong>" + esc(tRow.style) + "</strong><div class='inv-meta'>" + esc(tRow.brands || "") + "</div></td>" +
          '<td data-label="' + colChar + '">' + esc(tRow.profile || "") + "</td>" +
          '<td data-label="' + colBest + '">' + esc(tRow.best_for || "") + "</td>" +
        "</tr>"
      );
    }).join("");

    wrap.innerHTML =
      '<h3 class="guide-section-title">' + esc(L("Cin & Tonik Eşleştirme Matrisi", "Gin & Tonic Pairing Matrix")) + " (" + gtList.length + ", A → Z)</h3>" +
      '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(t("guideGtColGin")) + "</th><th>" + colTonic + "</th><th>" + colGarnish + "</th></tr></thead><tbody>" +
        (gtRows || '<tr><td colspan="3" class="inv-meta">' + esc(t("guideGtNoMatch")) + "</td></tr>") +
      "</tbody></table></div>" +
      (tonicRows
        ? '<h3 class="guide-section-title" style="margin-top:18px;">' + esc(t("guideTonicStylesTitle")) + "</h3>" +
          '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Tonik Stili", "Tonic Style")) + "</th><th>" + colChar + "</th><th>" + colBest + "</th></tr></thead><tbody>" + tonicRows + "</tbody></table></div>"
        : "");
  }

  /* 8-Tab Full-Page Spirits Library, Wine Guide, Mixology Guide & Party Calculator */
  function renderGuidePage() {
    var body = document.getElementById("guidePageBody");
    if (!body) return;
    var k = (state.bootstrap && state.bootstrap.knowledge) || {};
    var tabDefs = [
      { id: "gintonic", label: t("guideTabGt") },
      { id: "wine", label: t("guideTabWine") },
      { id: "anatolian", label: t("guideTabAnatolian") },
      { id: "library", label: t("guideTabLibrary") },
      { id: "balance", label: t("guideTabBalance") },
      { id: "diy", label: t("guideTabDiy") },
      { id: "shopping", label: t("guideTabShopping") },
      { id: "party", label: t("guideTabParty") }
    ];
    var tabsHtml =
      '<div class="guide-tabs" role="tablist" aria-label="' + esc(t("guideTabsAria")) + '">' +
        tabDefs.map(function (tab) {
          return '<button type="button" class="guide-tab ' + (state.guideTab === tab.id ? "active" : "") + '" data-guide-tab="' + tab.id + '">' + esc(tab.label) + "</button>";
        }).join("") +
      "</div>";

    var bodyHtml = "";

    if (state.guideTab === "gintonic") {
      bodyHtml =
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">' +
          '<input id="guideGtSearch" class="search-input" style="padding-left:12px;" type="search" placeholder="' + esc(t("guideGtSearchPh")) + '" value="' + esc(state.guideGtQuery || "") + '">' +
        "</div>" +
        '<div id="guideGtResults"></div>';
    } else if (state.guideTab === "wine") {
      var wg = k.wine_guide || {};
      var tg = wg.turkey_guide || null;
      var openSubs = state.openWineSubsections || {};
      var typeOrder = ["red", "white", "rose", "sparkling"];
      var sortedTypes = (wg.types || []).slice().sort(function (a, b) {
        var ia = typeOrder.indexOf(a.id);
        var ib = typeOrder.indexOf(b.id);
        if (ia === -1) ia = 99;
        if (ib === -1) ib = 99;
        return ia - ib;
      });

      var buildTurkeyWineMapSvg = function () {
        var mapItems = [
          { id: "marmara", label: t("guideWineMapMarmaraFull"), color: "#3B6FA0" },
          { id: "ege", label: t("guideWineMapAegean"), color: "#4B8B55" },
          { id: "ic-anadolu", label: t("guideWineMapCentralFull"), color: "#AD8E34" },
          { id: "akdeniz", label: t("guideWineMapMed"), color: "#C47B2B" },
          { id: "dogu", label: t("guideWineMapEastFull"), color: "#9B3F50" }
        ];
        var trPaths = {
          karadeniz: "M585,47L589,57L580,69L569,71L564,84L559,81L550,85L548,83L549,76L541,74L549,62L545,58L543,52L550,48L554,43L560,44L564,47L569,43ZM514,66L526,62L530,57L534,57L543,52L545,58L549,62L541,74L530,79L529,82L519,86L519,80ZM473,62L478,63L483,61L490,65L493,65L499,68L502,66L507,69L514,66L519,80L519,86L509,87L503,86L498,83L497,85L493,81L490,84L480,80L477,76L474,76L473,74ZM438,67L450,69L473,62L473,76L469,76L465,79L463,85L464,89L470,92L465,98L466,106L460,107L453,104L450,105L444,101L440,86L436,83L436,72ZM405,59L410,59L418,64L421,63L424,59L427,60L427,63L431,66L438,67L436,72L436,83L440,86L434,88L434,91L426,95L424,93L420,84L415,84L408,79L401,79L390,74L390,72L400,66ZM349,37L353,38L365,33L363,37L365,34L368,35L371,39L371,45L380,54L384,54L387,49L392,50L400,53L401,58L405,59L400,66L390,72L386,70L381,71L374,65L369,72L356,71L348,64L331,62L328,54L336,48L338,52L342,54L349,53L348,43ZM305,23L323,24L328,21L330,17L336,21L339,20L339,21L336,21L335,25L340,32L349,37L348,43L349,53L342,54L338,52L336,48L330,51L326,57L315,53L314,43L318,37L316,34L303,32ZM257,28L275,21L305,23L303,32L316,34L318,37L314,43L314,52L312,52L305,64L307,67L307,69L296,71L291,67L293,63L292,61L278,67L261,59L261,53L264,49L268,48L266,42L263,40L259,42L258,40L257,37L260,36ZM234,39L239,34L256,28L257,28L260,36L257,37L258,40L253,44L251,47L243,51L240,51L240,47L238,42ZM208,59L209,57L210,52L231,40L234,39L238,42L240,47L237,55L235,65L215,63ZM194,62L204,62L208,59L215,63L223,64L221,69L213,71L210,78L204,80L192,78L191,69L194,65ZM247,78L245,80L246,86L241,91L236,90L215,96L210,94L204,94L198,91L196,99L191,103L187,102L183,97L182,90L185,84L190,83L190,79L192,78L208,80L210,78L212,72L221,69L223,64L239,65L239,68L247,71ZM248,75L247,71L239,68L239,65L235,65L237,55L240,51L247,50L258,40L259,42L263,40L266,42L268,48L264,49L261,54L261,59L266,61L265,65L257,67L255,70ZM314,52L326,57L328,54L331,62L335,62L333,74L336,79L347,83L348,86L343,99L339,100L338,105L334,108L330,107L319,110L314,109L300,113L301,107L297,98L301,96L303,91L299,72L307,69L307,67L305,63L312,52ZM335,62L348,64L355,71L367,72L371,70L373,66L376,66L381,71L380,73L383,77L381,82L371,90L361,87L356,95L352,97L349,101L344,101L344,95L348,85L347,83L337,80L335,78L333,74ZM512,107L506,106L498,109L496,103L498,98L497,85L498,83L503,86L509,87L519,86L522,97L529,99L528,103L519,108ZM497,85L498,98L496,103L498,109L495,112L481,114L466,106L465,98L470,92L464,89L463,87L465,79L469,76L476,75L480,80L490,84L493,81Z",
          marmara: "M61,18L65,19L69,18L78,26L83,23L87,24L87,22L94,23L95,27L93,27L93,30L100,42L99,44L80,47L77,52L73,54L68,50L53,51L52,49L56,36L54,23ZM44,27L46,23L54,23L56,32L56,41L52,49L54,58L50,68L52,80L43,83L29,83L27,77L29,77L33,70L38,67L36,55L47,50L46,39L43,39L36,33L38,30L43,29ZM100,42L125,54L131,55L127,65L115,67L112,62L112,66L100,62L99,44ZM136,71L129,66L128,64L133,55L158,59L157,64L150,70L143,65ZM100,62L94,64L92,67L85,65L77,66L69,79L59,85L57,78L52,78L50,72L50,65L54,58L53,51L58,50L68,50L73,54L77,52L80,47L99,44ZM58,85L49,89L46,94L37,101L38,103L31,107L35,99L33,95L53,84L52,78L57,78ZM48,129L34,133L28,132L31,125L31,112L32,109L34,110L37,107L39,101L43,100L51,92L59,92L63,90L69,89L71,93L79,96L79,98L74,102L77,104L74,116L69,119L60,118L54,122L49,122ZM28,117L28,119L25,117ZM26,102L17,105L14,104L17,100L23,99L25,100L24,103ZM176,58L194,62L194,65L191,69L193,76L190,79L190,83L185,84L182,90L183,95L179,95L176,92L164,92L159,85L168,81L173,69L172,68L177,68L178,64L176,64L175,61ZM158,59L167,59L171,56L176,58L175,61L176,64L178,64L177,68L172,68L173,69L171,72L169,78L166,82L142,85L142,79L144,78L146,79L159,78L159,76L141,76L138,73L136,74L138,73L136,71L143,65L150,70L157,64ZM127,89L120,86L121,85L127,81L142,79L142,85L135,87L127,84ZM101,92L129,93L133,90L130,88L127,89L127,84L135,87L140,84L146,85L155,82L159,84L160,86L156,89L156,97L152,101L151,106L154,113L141,114L136,128L134,129L120,126L117,120L112,121L103,114L97,103L99,99L97,96ZM79,96L86,95L90,92L86,92L83,88L85,86L95,89L90,93L101,92L97,96L99,99L97,103L103,114L112,121L117,120L120,126L127,127L124,136L121,140L116,143L116,146L105,148L99,151L93,143L89,143L89,138L82,138L76,135L74,137L69,133L52,146L50,142L46,141L47,139L48,141L58,130L56,128L48,129L49,122L54,122L60,118L69,119L74,116L77,104L74,102L79,98ZM82,81L84,82L80,84L78,83L78,80ZM183,95L187,102L181,104L178,111L170,116L170,120L166,125L160,127L152,122L150,119L151,113L154,113L151,106L152,101L156,97L155,93L157,88L160,86L164,92L167,93L174,92Z",
          ege: "M68,202L68,198L64,198L59,194L55,195L51,188L47,188L46,192L43,189L40,188L39,186L38,187L33,185L36,183L35,181L39,183L42,181L41,178L43,178L40,176L39,177L37,169L40,167L43,168L47,174L45,179L48,184L49,178L53,181L65,177L57,178L53,173L56,175L54,171L50,168L51,168L50,165L53,164L56,165L57,163L56,161L58,162L58,160L62,158L61,156L55,157L53,155L52,152L56,150L52,146L69,133L73,135L78,149L77,152L71,157L67,164L70,170L72,172L79,172L88,182L93,179L97,180L99,184L104,183L109,184L113,192L102,196L78,198ZM73,223L71,225L66,225L67,215L60,212L67,209L68,202L78,198L102,196L113,192L117,192L120,196L120,204L124,210L118,215L113,215L114,220L103,216L98,220L94,221L86,220L77,217ZM137,272L131,268L132,260L128,261L129,257L132,257L131,256L126,252L122,258L122,257L119,254L115,254L114,249L110,250L109,246L106,247L108,248L107,250L103,250L104,248L102,248L104,253L102,253L95,260L92,258L97,256L92,255L98,253L97,249L91,252L84,252L82,256L72,255L72,253L80,251L82,249L95,250L95,244L99,245L101,241L105,240L93,239L79,242L74,240L73,241L72,240L68,242L67,238L70,236L68,235L73,234L76,237L79,235L78,232L80,232L81,229L77,231L77,229L75,230L76,226L75,227L73,227L76,217L94,221L98,220L103,216L105,216L110,219L114,220L115,224L119,225L121,231L130,236L132,243L137,245L141,238L142,243L144,241L148,240L151,245L147,253L147,258L144,261L144,264L140,264ZM151,113L150,119L152,122L160,127L166,125L171,131L177,144L174,148L170,150L165,162L158,166L158,162L151,158L147,159L146,164L137,165L131,163L129,165L127,154L124,150L118,148L116,143L121,140L127,127L132,129L136,128L141,114ZM116,146L125,151L129,162L129,165L122,171L125,178L122,184L125,186L122,187L119,192L113,192L109,184L104,183L99,184L97,180L92,179L88,182L79,172L72,172L67,165L71,157L78,151L74,137L76,135L82,138L89,138L89,143L93,143L99,151L105,148ZM117,192L120,192L122,187L133,186L136,188L140,187L142,185L148,184L149,178L153,177L158,178L163,186L162,190L151,198L150,203L155,205L156,208L146,216L148,223L137,245L132,243L130,236L121,231L119,225L115,224L113,215L118,215L124,209L120,204L121,197ZM129,165L131,163L137,165L146,164L149,158L155,159L158,162L157,170L153,177L149,178L149,183L142,185L139,187L133,186L129,187L122,184L125,178L122,171ZM158,166L165,162L170,150L174,148L177,144L183,149L191,144L194,146L205,141L211,149L220,149L220,156L216,163L216,168L210,175L204,179L199,174L188,185L180,189L170,197L167,205L156,208L155,205L150,203L150,199L163,189L158,178L153,177Z",
          "ic-anadolu": "M191,103L196,99L198,91L204,94L210,94L215,96L236,90L241,91L246,86L245,80L247,78L252,79L262,83L273,95L276,95L277,92L284,95L283,109L277,110L273,121L282,144L296,152L294,156L296,162L292,166L280,169L276,162L277,152L275,148L267,143L265,144L264,149L259,146L253,152L250,151L246,153L239,150L233,151L225,146L231,141L229,138L228,128L225,121L226,116L222,113L221,108L204,107L194,109ZM187,102L191,103L194,109L204,107L221,108L222,113L226,116L225,121L228,128L229,138L231,141L225,146L224,149L211,149L205,141L194,146L191,144L183,149L177,144L171,131L166,125L170,120L170,116L178,111L181,104ZM247,78L248,75L255,70L257,67L265,65L266,61L278,67L292,61L293,63L291,67L292,69L299,72L301,74L300,80L303,92L301,96L297,98L277,92L273,95L262,83L252,79ZM390,72L390,74L398,78L408,79L415,84L420,84L422,89L418,95L412,98L392,100L388,109L369,113L366,104L354,106L349,101L352,97L356,95L361,87L371,90L380,84L383,77L380,72L386,70ZM422,89L424,93L427,95L431,92L434,91L434,88L440,86L444,101L450,105L453,104L460,107L459,111L453,112L450,111L447,115L447,117L453,117L447,122L446,128L449,133L446,136L447,145L439,150L432,150L424,154L420,153L420,162L410,171L392,171L398,151L397,147L391,145L385,146L381,145L370,144L360,139L372,125L373,120L369,113L388,109L392,100L412,98L418,95ZM225,146L233,151L239,150L246,153L250,151L253,152L259,146L264,149L266,143L275,148L277,152L276,162L280,169L276,174L273,185L276,196L279,200L303,197L305,201L308,203L313,209L311,220L315,224L315,227L303,234L291,219L289,213L286,213L278,218L268,219L264,221L251,237L251,242L255,243L255,246L245,255L245,249L240,246L241,243L231,233L224,228L209,224L207,222L208,217L207,213L211,207L211,197L217,192L205,182L204,179L216,168L216,163L220,156L220,149L224,149ZM245,255L255,246L255,243L251,242L251,237L264,221L281,217L286,213L290,213L291,219L303,234L290,239L277,241L272,244L270,249L268,248L263,249L265,255L272,260L267,260L266,264L252,265L248,261ZM315,225L311,220L313,209L308,203L305,201L303,197L315,180L321,179L326,182L329,180L333,189L339,189L341,199L338,205L334,210L327,209L326,211L327,217L325,224ZM338,205L341,199L339,189L333,189L329,180L334,172L334,166L330,160L333,151L341,153L357,143L360,139L370,144L381,145L385,146L391,145L397,147L398,151L392,171L383,183L380,177L375,177L371,180L365,190L353,199L353,207ZM280,169L292,166L296,162L294,156L296,153L299,155L301,158L306,156L305,169L311,170L310,176L315,180L303,197L281,200L278,199L273,188L276,174ZM329,180L326,182L321,179L315,180L310,176L311,170L305,169L306,156L311,159L311,154L321,148L319,145L319,135L325,136L332,146L333,151L330,160L334,166L334,172ZM349,101L354,106L366,104L368,106L367,110L373,120L372,125L357,143L341,153L333,151L332,146L325,136L317,131L311,123L307,122L301,118L300,113L314,109L319,110L330,107L334,108L338,105L339,100L343,99ZM296,153L296,152L282,144L282,142L286,135L291,130L295,122L300,117L307,122L311,123L323,136L318,136L321,148L311,154L311,159L306,156L301,158L299,155ZM282,142L273,121L277,110L283,109L284,95L297,98L301,107L300,111L300,117L295,122L291,130L286,135Z",
          akdeniz: "M389,248L384,264L386,270L388,271L389,274L381,276L379,275L378,285L373,287L371,293L366,290L365,288L363,288L365,284L359,271L373,256L370,247L367,244L364,246L363,244L367,240L374,240L378,243L381,243ZM249,281L242,277L230,261L224,259L207,249L188,247L185,246L181,250L181,262L178,267L179,270L175,276L175,273L170,271L151,279L150,276L148,277L149,276L142,275L142,273L140,274L137,272L140,264L144,264L144,261L147,258L147,253L151,245L155,242L159,233L172,228L177,231L188,231L194,224L197,225L205,222L211,226L224,228L241,243L240,247L245,249L247,258L252,265L252,273ZM330,253L323,249L317,251L301,267L301,270L298,271L297,275L294,271L287,279L286,276L283,279L279,278L269,279L267,281L262,280L257,283L249,281L252,273L252,265L266,264L267,260L272,260L265,255L263,249L268,248L270,249L272,244L277,241L290,239L303,234L315,225L325,224L329,230L330,237L335,240L334,250ZM364,246L359,251L353,252L352,255L354,253L356,253L353,255L353,256L356,254L353,258L349,258L350,259L347,259L344,261L330,253L334,250L335,240L330,237L329,230L325,224L327,217L326,211L327,209L334,210L338,205L353,207L353,199L365,190L371,180L378,176L383,183L380,187L378,198L378,209L376,212L370,212L364,225L365,231L369,232L370,236L368,240L367,240L363,244ZM204,179L205,182L217,192L211,197L211,207L207,213L208,217L207,222L197,225L194,224L190,221L186,211L179,210L173,204L166,209L163,210L162,207L167,205L170,197L180,189L188,185L199,174ZM141,238L148,222L146,216L159,207L162,207L165,210L173,204L179,210L186,211L190,221L194,224L187,231L177,231L172,228L165,230L159,233L152,244L148,240L141,243ZM383,183L390,171L396,170L402,171L410,171L408,177L416,177L425,182L427,185L424,193L419,205L414,210L416,215L421,218L421,223L407,226L402,231L399,230L396,225L391,229L385,224L376,226L374,219L376,212L378,209L378,198L380,187ZM376,212L374,219L376,226L385,224L391,229L381,243L378,243L374,240L368,240L369,233L365,231L364,228L370,212Z",
          dogu: "M593,40L598,40L597,43L599,45L600,44L611,52L608,55L610,55L612,58L618,57L620,60L599,70L597,82L589,83L581,72L580,69L589,57L586,47L590,41ZM617,228L608,225L602,227L597,224L590,234L583,236L582,230L578,227L572,232L567,234L566,231L560,226L567,222L564,210L569,212L576,213L578,210L583,210L603,213L608,207L618,209L617,215L618,220ZM641,227L638,227L632,232L621,230L617,228L618,209L636,207L640,201L642,201L651,203L653,207L657,207L659,210L657,213L659,215L658,222L666,228L665,235L659,233L650,239L649,242L647,242L645,237L647,233L647,230ZM666,125L659,119L654,123L654,125L634,125L624,117L617,118L615,111L617,108L627,105L640,109L648,107L656,112ZM654,125L652,134L649,136L641,136L639,137L640,138L635,140L628,138L624,140L613,135L606,139L608,142L607,147L592,153L592,143L585,132L587,120L582,119L580,115L585,115L590,112L596,113L607,110L613,110L615,111L616,118L618,119L623,116L634,125ZM640,138L641,144L645,148L644,155L648,160L647,168L649,170L648,180L652,180L654,182L646,200L640,201L636,207L614,209L608,207L605,209L604,206L605,190L595,188L593,179L594,177L600,173L610,159L604,152L604,149L608,146L608,142L606,139L613,135L624,140L628,138L635,140ZM619,61L620,65L626,68L629,76L629,83L624,88L626,91L625,94L629,103L627,105L617,108L615,111L607,110L596,113L590,112L587,107L577,101L576,99L577,96L589,91L589,83L597,82L599,70ZM567,234L553,238L543,238L533,235L526,236L511,244L507,238L507,233L503,230L502,224L507,219L519,212L521,209L540,207L545,216L549,218L554,217L564,210L567,222L560,226L566,231ZM483,254L475,256L469,254L459,254L451,247L442,245L435,248L433,239L430,238L429,227L434,221L440,223L443,220L451,219L456,214L464,212L461,210L466,210L464,208L467,208L467,206L465,206L467,205L467,201L471,197L475,195L484,198L492,204L497,206L498,217L502,224L503,230L507,233L507,238L511,244L494,252ZM418,255L415,257L408,256L402,258L399,252L389,248L395,244L397,240L408,250ZM435,248L418,255L408,250L397,240L395,244L389,248L381,243L389,231L396,225L399,230L402,231L407,226L420,224L421,218L429,217L436,221L433,222L429,229L430,238L433,239ZM446,147L446,136L449,133L446,128L447,122L453,117L447,117L447,115L450,111L453,112L459,111L460,107L466,106L483,114L495,112L498,109L506,106L512,107L511,112L518,113L521,119L525,123L523,130L508,128L502,130L497,128L492,131L479,131L469,134L463,138L463,142L459,146L460,152L458,152L454,149ZM460,152L459,146L463,142L463,138L473,132L492,131L497,128L502,130L508,128L521,129L518,132L516,131L509,137L504,138L503,149L499,150L497,158L492,161L486,162L484,164L471,158L462,159ZM565,146L576,140L577,135L585,132L592,143L592,153L587,156L580,156L575,158L574,161L571,161L572,166L566,171L560,170L550,173L549,169L542,158L546,150L542,139L543,137L552,137L559,145ZM585,132L577,135L576,140L565,146L559,145L552,137L543,137L540,133L531,128L526,130L523,130L525,123L521,119L518,113L511,112L512,107L519,108L528,103L530,100L522,97L519,86L529,82L530,79L541,74L549,76L548,83L550,85L559,81L564,84L569,71L580,69L581,72L589,83L589,91L577,96L576,99L578,102L587,107L590,112L585,115L580,115L582,119L587,120ZM410,171L420,162L420,153L427,153L446,147L454,149L458,152L454,154L456,164L451,164L446,171L447,174L458,179L462,178L467,183L472,182L473,185L471,190L462,193L454,192L455,187L449,188L442,195L439,201L419,205L427,185L425,182L416,177L408,177ZM460,152L462,159L471,158L484,164L486,162L495,160L498,156L499,149L515,143L516,145L512,154L515,162L514,165L512,165L510,169L513,176L501,176L499,175L493,180L468,183L462,178L458,179L450,176L446,171L451,164L456,164L454,154ZM554,173L560,170L566,171L572,166L571,161L574,161L576,158L581,156L589,155L597,150L604,149L605,154L610,159L600,173L594,177L595,188L597,189L594,199L572,187L567,189L559,187L557,174ZM503,149L504,138L509,137L516,131L518,132L521,129L526,130L531,128L540,133L543,137L542,140L546,150L542,158L545,165L533,171L521,170L518,175L513,176L510,169L512,165L514,165L515,161L512,154L516,145L515,143ZM421,218L414,213L416,209L419,205L439,201L442,195L449,188L455,187L454,192L462,193L469,191L472,189L477,189L476,194L471,197L467,201L467,204L465,206L467,206L467,208L464,208L466,210L461,210L464,212L456,214L451,219L443,220L440,223L429,217ZM545,165L549,169L551,175L545,178L544,192L538,203L539,207L521,209L519,212L507,219L502,224L498,217L497,206L492,204L482,197L475,195L477,189L472,189L472,182L493,180L499,175L501,176L517,176L521,170L533,171ZM551,174L557,174L559,185L555,194L552,195L551,199L564,210L554,217L549,218L545,216L538,203L544,192L545,178L551,175ZM559,187L567,189L572,187L593,199L596,198L597,189L605,190L605,211L603,213L578,210L576,213L564,210L551,199L552,195L555,194Z",
          lakes: "M189,185L192,185L191,190L193,192L195,197L192,204L188,199L191,194L187,190L187,187ZM212,214L207,201L207,199L210,198L215,203L216,207L218,206L220,210L220,211ZM279,155L278,160L282,164L284,158L287,168L289,169L284,171L282,176L269,165L271,157L275,155L274,147L275,147L279,151L280,154ZM609,183L602,182L603,180L601,179L602,178L600,177L600,175L597,178L594,178L590,175L587,176L586,174L582,176L581,175L585,172L584,170L587,170L585,166L586,165L595,162L608,162L612,158L609,157L608,159L609,159L608,159L607,156L615,155L615,154L616,155L618,153L626,155L627,156L623,157L618,161L615,160L610,169L607,170L611,170L615,173L615,178L610,180Z"
        };
        var legendHtml = mapItems.map(function (it) {
          return (
            '<button type="button" class="wine-map-pill" data-map-jump="' + esc(it.id) + '">' +
              '<span class="wine-region-dot" style="background:' + esc(it.color) + ';"></span>' +
              esc(it.label) +
            "</button>"
          );
        }).join("");
        return (
          '<div class="wine-tr-map-wrap">' +
            '<svg class="wine-tr-map-svg" viewBox="0 0 680 310" role="img" aria-label="' + esc(t("guideWineMapAria")) + '">' +
              '<path class="wine-map-neutral" fill-rule="nonzero" d="' + trPaths.karadeniz + '" />' +
              '<path class="wine-map-region" data-map-region="marmara" fill="#3B6FA0" stroke="#3B6FA0" fill-rule="nonzero" d="' + trPaths.marmara + '" />' +
              '<path class="wine-map-region" data-map-region="ege" fill="#4B8B55" stroke="#4B8B55" fill-rule="nonzero" d="' + trPaths.ege + '" />' +
              '<path class="wine-map-region" data-map-region="ic-anadolu" fill="#AD8E34" stroke="#AD8E34" fill-rule="nonzero" d="' + trPaths["ic-anadolu"] + '" />' +
              '<path class="wine-map-region" data-map-region="akdeniz" fill="#C47B2B" stroke="#C47B2B" fill-rule="nonzero" d="' + trPaths.akdeniz + '" />' +
              '<path class="wine-map-region" data-map-region="dogu" fill="#9B3F50" stroke="#9B3F50" fill-rule="nonzero" d="' + trPaths.dogu + '" />' +
              '<path class="wine-map-water" d="' + trPaths.lakes + '" />' +
              '<text class="wine-map-sea" x="305" y="54" text-anchor="middle">' + esc(t("guideWineMapBlackSea")) + "</text>" +
              '<text class="wine-map-label" x="96" y="42" text-anchor="middle">' + esc(t("guideWineMapMarmara")) + "</text>" +
              '<text class="wine-map-sub" x="96" y="54" text-anchor="middle">' + esc(t("guideWineMapMarmaraSub")) + "</text>" +
              '<text class="wine-map-label" x="116" y="180" text-anchor="middle">' + esc(t("guideWineMapAegean")) + "</text>" +
              '<text class="wine-map-sub" x="116" y="193" text-anchor="middle">' + esc(t("guideWineMapAegeanSub")) + "</text>" +
              '<text class="wine-map-label" x="325" y="140" text-anchor="middle">' + esc(t("guideWineMapCentral")) + "</text>" +
              '<text class="wine-map-sub" x="325" y="153" text-anchor="middle">' + esc(t("guideWineMapCentralSub")) + "</text>" +
              '<text class="wine-map-label" x="284" y="250" text-anchor="middle">' + esc(t("guideWineMapMed")) + "</text>" +
              '<text class="wine-map-sub" x="284" y="262" text-anchor="middle">' + esc(t("guideWineMapMedSub")) + "</text>" +
              '<text class="wine-map-label" x="502" y="176" text-anchor="middle">' + esc(t("guideWineMapEast")) + "</text>" +
              '<text class="wine-map-sub" x="502" y="189" text-anchor="middle">' + esc(t("guideWineMapEastSub")) + "</text>" +
            "</svg>" +
            '<div class="wine-tr-map-legend">' + legendHtml + "</div>" +
            '<p class="wine-note-muted wine-map-caption">' + esc(t("guideWineMapCaption")) + "</p>" +
          "</div>"
        );
      };

      var typeCardsHtml = sortedTypes.map(function (wt) {
        return (
          '<article class="wine-type-card" style="--wine-accent:' + esc(wt.accent || "#D99B26") + ';">' +
            '<div class="guide-card-head">' +
              '<h4 class="wine-type-title">' + esc(wt.name) + "</h4>" +
              '<span class="pill">' + esc(wt.serve_temp || "") + "</span>" +
            "</div>" +
            '<p style="margin:0;font-size:0.84rem;color:var(--text-soft);line-height:1.45;">' + esc(wt.taste_summary || "") + "</p>" +
            '<div class="inv-meta"><strong>' + esc(t("guideWineBody")) + "</strong> " + esc(wt.body || "") + "</div>" +
            '<div class="inv-meta"><strong>' + esc(t("guideWineGlass")) + "</strong> " + esc(wt.glass || "") + "</div>" +
            '<div class="inv-meta"><strong>' + esc(t("guideWineGrapes")) + "</strong> " + esc(wt.key_grapes || "") + "</div>" +
            '<div class="inv-meta"><strong>' + esc(t("guideWinePairing")) + "</strong> " + esc(wt.food_pairing || "") + "</div>" +
            (wt.tip ? '<div class="inv-meta" style="color:var(--accent);"><strong>' + esc(t("guideWineTip")) + "</strong> " + esc(wt.tip) + "</div>" : "") +
          "</article>"
        );
      }).join("");

      var rawCountries = (wg.countries || []).slice();
      var trFirst = rawCountries.filter(function (c) {
        return isTurkeyName(c.country);
      });
      var others = rawCountries.filter(function (c) {
        return !isTurkeyName(c.country);
      });
      var orderedCountries = trFirst.concat(others);

      var countriesHtml = orderedCountries.map(function (c, idx) {
        var cname = String(c.country || "");
        var isTr = isTurkeyName(cname);
        var isOpen = Object.prototype.hasOwnProperty.call(state.openWineCountries, cname)
          ? Boolean(state.openWineCountries[cname])
          : idx === 0;
        var regions = (c.regions || []).map(function (rg) {
          var rgIdAttr = rg.id ? ' id="wine-region-' + esc(rg.id) + '"' : "";
          var rgAccentStyle = rg.accent ? ' style="--region-accent:' + esc(rg.accent) + ';"' : "";
          var rgDot = rg.accent ? '<span class="wine-region-dot" style="background:' + esc(rg.accent) + ';"></span>' : "";
          return (
            '<div class="wine-region-card"' + rgIdAttr + rgAccentStyle + ">" +
              '<div class="wine-region-head">' + rgDot + "<span>" + esc(rg.region) + "</span></div>" +
              (rg.climate ? '<div class="inv-meta"><strong>' + esc(t("guideWineClimate")) + "</strong> " + esc(rg.climate) + "</div>" : "") +
              '<div class="inv-meta"><strong>' + esc(L("Üzümler:", "Grapes:")) + "</strong> " + esc(rg.grapes || "") + "</div>" +
              '<p style="margin:2px 0 0;font-size:0.82rem;color:var(--text-soft);line-height:1.42;">' + esc(rg.style_notes || "") + "</p>" +
            "</div>"
          );
        }).join("");

        var trExtraHtml = "";
        if (isTr && tg) {
          var colStyle = esc(t("guideWineStyleCol"));
          var colBody = esc(t("guideWineBodyCol"));
          var colAromas = esc(t("guideWineAromasCol"));
          var colPair = esc(t("guideWinePairCol"));
          var localRows = (tg.local_grapes_table || []).map(function (row) {
            return (
              "<tr>" +
                "<td><strong>" + esc(row.grape) + "</strong></td>" +
                '<td data-label="' + colStyle + '">' + esc(row.style) + "</td>" +
                '<td data-label="' + colBody + '">' + esc(row.body) + "</td>" +
                '<td data-label="' + colAromas + '">' + esc(row.aromas) + "</td>" +
                '<td data-label="' + colPair + '">' + esc(row.pairing) + "</td>" +
              "</tr>"
            );
          }).join("");
          var intlCards = (tg.international_grapes || []).map(function (it) {
            return (
              '<div class="guide-card">' +
                '<span class="guide-card-title">' + esc(it.grape) + "</span>" +
                "<p>" + esc(it.notes) + "</p>" +
              "</div>"
            );
          }).join("");
          var colLogic = esc(L("Birleşimin Mantığı", "Blending Logic"));
          var colTypProf = esc(L("Tipik Tadım Profili", "Typical Tasting Profile"));
          var blendRows = (tg.blends_table || []).map(function (bl) {
            return (
              "<tr>" +
                "<td><strong>" + esc(bl.blend) + "</strong></td>" +
                '<td data-label="' + colLogic + '">' + esc(bl.logic) + "</td>" +
                '<td data-label="' + colTypProf + '">' + esc(bl.profile) + "</td>" +
              "</tr>"
            );
          }).join("");
          var openLocal = Object.prototype.hasOwnProperty.call(openSubs, "tr-local-grapes") ? Boolean(openSubs["tr-local-grapes"]) : true;
          var openIntl = Object.prototype.hasOwnProperty.call(openSubs, "tr-international") ? Boolean(openSubs["tr-international"]) : false;
          var openBlends = Object.prototype.hasOwnProperty.call(openSubs, "tr-blends") ? Boolean(openSubs["tr-blends"]) : false;

          if (localRows) {
            trExtraHtml +=
              '<details class="inv-accordion wine-sub-acc" data-wine-sub="tr-local-grapes"' + (openLocal ? " open" : "") + ">" +
                '<summary class="inv-accordion-head">' +
                  '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(L("Başlıca Yerel Üzümler: Hızlı Bakış", "Key Native Grapes: At a Glance")) + "</span>" +
                  '<span class="inv-accordion-meta"><span class="pill">' + esc(t("guideWineCountGrapes", { n: (tg.local_grapes_table || []).length })) + "</span></span>" +
                "</summary>" +
                '<div class="inv-accordion-body">' +
                  (tg.local_grapes_note ? '<p class="wine-note-muted">' + esc(tg.local_grapes_note) + "</p>" : "") +
                  '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(t("guideWineGrapeCol")) + "</th><th>" + colStyle + "</th><th>" + colBody + "</th><th>" + colAromas + "</th><th>" + colPair + "</th></tr></thead><tbody>" + localRows + "</tbody></table></div>" +
                "</div>" +
              "</details>";
          }
          if (intlCards) {
            trExtraHtml +=
              '<details class="inv-accordion wine-sub-acc" data-wine-sub="tr-international"' + (openIntl ? " open" : "") + ">" +
                '<summary class="inv-accordion-head">' +
                  '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(t("guideWineIntlGrapes")) + "</span>" +
                  '<span class="inv-accordion-meta"><span class="pill">' + esc(t("guideWineCountVars", { n: (tg.international_grapes || []).length })) + "</span></span>" +
                "</summary>" +
                '<div class="inv-accordion-body">' +
                  (tg.international_intro ? '<p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-soft);line-height:1.48;">' + esc(tg.international_intro) + "</p>" : "") +
                  '<div class="guide-grid">' + intlCards + "</div>" +
                "</div>" +
              "</details>";
          }
          if (blendRows) {
            trExtraHtml +=
              '<details class="inv-accordion wine-sub-acc" data-wine-sub="tr-blends"' + (openBlends ? " open" : "") + ">" +
                '<summary class="inv-accordion-head">' +
                  '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(L("Köprü Kuranlar: Yerel ve Karma Kupajlar", "Bridging Worlds: Native & Blended Wines")) + "</span>" +
                  '<span class="inv-accordion-meta"><span class="pill">' + esc(t("guideWineCountBlends", { n: (tg.blends_table || []).length })) + "</span></span>" +
                "</summary>" +
                '<div class="inv-accordion-body">' +
                  (tg.blends_intro ? '<p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-soft);line-height:1.48;">' + esc(tg.blends_intro) + "</p>" : "") +
                  '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Kupaj", "Blend")) + "</th><th>" + colLogic + "</th><th>" + colTypProf + "</th></tr></thead><tbody>" + blendRows + "</tbody></table></div>" +
                "</div>" +
              "</details>";
          }
        }

        var trHeaderIntro = isTr && tg
          ? '<div class="ratio-hero wine-tr-hero"><strong>' + esc(tg.title || L("Anadolu'dan Kadehe: Türkiye Şarapları Rehberi", "From Anatolia to the Glass: Turkish Wine Guide")) + "</strong>" +
            (c.intro ? "<p>" + esc(c.intro) + "</p>" : "") +
            "</div>" +
            buildTurkeyWineMapSvg()
          : (c.intro ? '<p style="margin:0 0 10px;font-size:0.85rem;color:var(--text-soft);line-height:1.48;">' + esc(c.intro) + "</p>" : "");

        return (
          '<details class="inv-accordion wine-country-acc" data-wine-country="' + esc(cname) + '"' + (isOpen ? " open" : "") + ">" +
            '<summary class="inv-accordion-head">' +
              '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(cname) + "</span>" +
              '<span class="inv-accordion-meta"><span class="pill">' + esc(t("guideWineRegionsCount", { n: (c.regions || []).length })) + "</span></span>" +
            "</summary>" +
            '<div class="inv-accordion-body">' +
              trHeaderIntro +
              '<div class="wine-region-grid">' + regions + "</div>" +
              trExtraHtml +
            "</div>" +
          "</details>"
        );
      }).join("");

      var pairingsSectionHtml = "";
      if (tg && (tg.pairing_categories || []).length) {
        var principlesHtml = (tg.pairing_principles || []).map(function (pr, pidx) {
          return (
            '<div class="guide-card wine-principle-card">' +
              '<div class="guide-card-head" style="justify-content:flex-start;">' +
                '<span class="wine-principle-num">' + (pidx + 1) + "</span>" +
                '<span class="guide-card-title">' + esc(pr.title) + "</span>" +
              "</div>" +
              "<p>" + esc(pr.detail) + "</p>" +
            "</div>"
          );
        }).join("");

        var colPairRec = esc(L("Önerilen Şarap & Uyum", "Recommended Wine & Pairing"));
        var catAccHtml = (tg.pairing_categories || []).map(function (cat, cidx) {
          var subKey = "pair-" + (cat.id || cidx);
          var isCatOpen = Object.prototype.hasOwnProperty.call(openSubs, subKey) ? Boolean(openSubs[subKey]) : cidx < 2;
          var rows = (cat.items || []).map(function (it) {
            return (
              "<tr>" +
                "<td><strong>" + esc(it.dish) + "</strong></td>" +
                '<td data-label="' + colPairRec + '">' + esc(it.wines) + "</td>" +
              "</tr>"
            );
          }).join("");
          return (
            '<details class="inv-accordion wine-sub-acc" data-wine-sub="' + esc(subKey) + '"' + (isCatOpen ? " open" : "") + ">" +
              '<summary class="inv-accordion-head">' +
                '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(cat.category) + "</span>" +
                '<span class="inv-accordion-meta"><span class="pill">' + esc(t("guideWineCountPairs", { n: (cat.items || []).length })) + "</span></span>" +
              "</summary>" +
              '<div class="inv-accordion-body">' +
                '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Yemek / Sofralık", "Dish / Course")) + "</th><th>" + colPairRec + "</th></tr></thead><tbody>" + rows + "</tbody></table></div>" +
              "</div>" +
            "</details>"
          );
        }).join("");

        var colTemp = esc(L("Önerilen Sıcaklık", "Recommended Temp"));
        var tempRows = (tg.serve_temps || []).map(function (st) {
          return (
            "<tr>" +
              "<td><strong>" + esc(st.style) + "</strong></td>" +
              '<td data-label="' + colTemp + '"><span class="pill wine-temp-pill">' + esc(st.temp) + "</span></td>" +
            "</tr>"
          );
        }).join("");

        pairingsSectionHtml =
          '<h3 class="guide-section-title" style="margin-top:16px;">' + esc(t("guideWinePairPrinciples")) + "</h3>" +
          (tg.pairing_intro ? '<p style="margin:0 0 10px;font-size:0.85rem;color:var(--text-soft);line-height:1.48;">' + esc(tg.pairing_intro) + "</p>" : "") +
          (principlesHtml ? '<div class="wine-principles-grid">' + principlesHtml + "</div>" : "") +
          catAccHtml +
          (tempRows
            ? '<h3 class="guide-section-title" style="margin-top:16px;">' + esc(t("guideWineServeTemps")) + "</h3>" +
              (tg.serve_temp_intro ? '<p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-soft);line-height:1.48;">' + esc(tg.serve_temp_intro) + "</p>" : "") +
              '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Şarap Stili", "Wine Style")) + "</th><th>" + colTemp + "</th></tr></thead><tbody>" + tempRows + "</tbody></table></div>"
            : "") +
          (tg.closing_note ? '<div class="ratio-hero" style="margin-top:12px;">' + esc(tg.closing_note) + "</div>" : "");
      } else {
        var colDish = esc(L("Yemek / Meze", "Dish / Meze"));
        var colWhy = esc(L("Neden Uyumlu?", "Why It Works"));
        var pairingRows = (wg.turkish_pairings || []).map(function (p) {
          return (
            "<tr>" +
              "<td><strong>" + esc(p.wine) + "</strong></td>" +
              '<td data-label="' + colDish + '">' + esc(p.dish) + "</td>" +
              '<td data-label="' + colWhy + '">' + esc(p.why) + "</td>" +
            "</tr>"
          );
        }).join("");
        if (pairingRows) {
          pairingsSectionHtml =
            '<h3 class="guide-section-title" style="margin-top:16px;">' + esc(L("Türk Mutfağı & Şarap Eşleşmeleri", "Turkish Cuisine & Wine Pairings")) + "</h3>" +
            '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Şarap / Üzüm", "Wine / Grape")) + "</th><th>" + colDish + "</th><th>" + colWhy + "</th></tr></thead><tbody>" + pairingRows + "</tbody></table></div>";
        }
      }

      var sg = wg.sangria || null;
      var sangriaHtml = "";
      if (sg) {
        var sgStyles = (sg.styles || []).map(function (st) {
          return (
            '<div class="guide-card">' +
              '<span class="guide-card-title">' + esc(st.title || "") + "</span>" +
              '<div class="inv-meta"><strong>' + esc(L("Şarap Seçimi:", "Wine Choice:")) + "</strong> " + esc(st.wine_choice || "") + "</div>" +
              '<div class="inv-meta"><strong>' + esc(L("Meyve & Aroma:", "Fruit & Notes:")) + "</strong> " + esc(st.fruits_and_notes || "") + "</div>" +
              (st.serve_tip ? '<div class="inv-meta" style="color:var(--accent);margin-top:4px;"><strong>' + esc(L("Servis İpucu:", "Serving Tip:")) + "</strong> " + esc(st.serve_tip) + "</div>" : "") +
            "</div>"
          );
        }).join("");
        var sgTips = (sg.tips || []).map(function (tp) {
          return "<li>" + esc(tp) + "</li>";
        }).join("");
        sangriaHtml =
          '<h3 class="guide-section-title" style="margin-top:16px;">' + esc(t("guideWineSangriaTitle")) + " (" + esc(L("Kırmızı & Beyaz Şarap Kokteylleri", "Red & White Wine Punches")) + ")</h3>" +
          (sg.intro ? '<div class="ratio-hero" style="margin-bottom:10px;">' + esc(sg.intro) + "</div>" : "") +
          (sgStyles ? '<div class="guide-grid">' + sgStyles + "</div>" : "") +
          (sgTips ? '<ul class="guide-step-list">' + sgTips + "</ul>" : "");
      }

      var glossaryCards = (wg.glossary || []).map(function (g) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(g.term) + "</span>" +
            "<p>" + esc(g.meaning) + "</p>" +
          "</div>"
        );
      }).join("");

      bodyHtml =
        '<h3 class="guide-section-title">' + esc(t("guideWineTypesTitle")) + "</h3>" +
        '<div class="wine-type-grid">' + typeCardsHtml + "</div>" +
        '<h3 class="guide-section-title">' + esc(t("guideWineCountriesTitle")) + "</h3>" +
        countriesHtml +
        pairingsSectionHtml +
        sangriaHtml +
        (glossaryCards
          ? '<h3 class="guide-section-title" style="margin-top:16px;">' + esc(t("guideWineGlossary")) + "</h3>" +
            '<div class="wine-glossary-grid">' + glossaryCards + "</div>"
          : "");
    } else if (state.guideTab === "anatolian") {
      var an = k.anatolian_mixology || {};
      var pillarCards = (an.flavor_pillars || []).map(function (fp) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(fp.title) + "</span>" +
            '<span class="guide-card-effect">' + esc(fp.ingredients || "") + "</span>" +
            "<p>" + esc(fp.profile || "") + "</p>" +
            (fp.examples ? '<div class="inv-meta"><strong>' + esc(L("Örnekler:", "Examples:")) + "</strong> " + esc(fp.examples) + "</div>" : "") +
          "</div>"
        );
      }).join("");
      var colMeze = esc(L("Meze / Yemek", "Meze / Dish"));
      var colWhyAn = esc(L("Neden Uyumlu?", "Why It Works"));
      var mezeRows = (an.meze_pairings || []).map(function (mp) {
        return (
          "<tr>" +
            "<td><strong>" + esc(mp.cocktail) + "</strong></td>" +
            '<td data-label="' + colMeze + '">' + esc(mp.meze) + "</td>" +
            '<td data-label="' + colWhyAn + '">' + esc(mp.why) + "</td>" +
          "</tr>"
        );
      }).join("");
      var rbTips = (an.raki_beer_tips || []).map(function (tp) {
        return "<li>" + esc(tp) + "</li>";
      }).join("");

      bodyHtml =
        (an.philosophy ? '<div class="ratio-hero">' + esc(an.philosophy) + "</div>" : "") +
        '<h3 class="guide-section-title">' + esc(t("guideAnatolianPillars")) + "</h3>" +
        '<div class="guide-grid">' + pillarCards + "</div>" +
        '<h3 class="guide-section-title">' + esc(t("guideAnatolianMeze")) + "</h3>" +
        '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Kokteyl / Mocktail", "Cocktail / Mocktail")) + "</th><th>" + colMeze + "</th><th>" + colWhyAn + "</th></tr></thead><tbody>" + mezeRows + "</tbody></table></div>" +
        (rbTips
          ? '<h3 class="guide-section-title" style="margin-top:16px;">' + esc(t("guideAnatolianRakiBeer")) + "</h3>" +
            '<ul class="guide-step-list">' + rbTips + "</ul>"
          : "");
    } else if (state.guideTab === "library") {
      var families = k.spirits_library || [];
      var colProfBrands = esc(L("Profil & Markalar", "Profile & Brands"));
      var colUse = esc(L("Kullanım Alanı", "Best Use"));
      bodyHtml = families.map(function (fam, idx) {
        var stylesRows = (fam.styles || []).map(function (s) {
          return (
            "<tr>" +
              "<td><strong>" + esc(s.name) + "</strong></td>" +
              '<td data-label="' + colProfBrands + '">' + esc(s.profile || "") + "<div class='inv-meta'><strong>" + esc(L("Markalar:", "Brands:")) + "</strong> " + esc(s.brands || "") + "</div></td>" +
              '<td data-label="' + colUse + '">' + esc(s.best_for || "") + "</td>" +
            "</tr>"
          );
        }).join("");
        var tipsHtml = (fam.tips || []).length
          ? '<ul class="guide-step-list" style="margin-top:10px;">' + fam.tips.map(function (tp) { return "<li>" + esc(tp) + "</li>"; }).join("") + "</ul>"
          : "";
        return (
          '<details class="inv-accordion"' + (idx === 0 ? " open" : "") + ">" +
            '<summary class="inv-accordion-head">' +
              '<span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(fam.title) + "</span>" +
              '<span class="inv-accordion-meta"><span class="pill">' + esc(L((fam.styles || []).length + " tür", (fam.styles || []).length + " styles")) + "</span></span>" +
            "</summary>" +
            '<div class="inv-accordion-body">' +
              '<p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-soft);">' + esc(fam.summary || "") + "</p>" +
              '<div class="table-scroll"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Tür / Stil", "Type / Style")) + "</th><th>" + colProfBrands + "</th><th>" + colUse + "</th></tr></thead><tbody>" + stylesRows + "</tbody></table></div>" +
              tipsHtml +
            "</div>" +
          "</details>"
        );
      }).join("");
    } else if (state.guideTab === "balance") {
      var tb = k.taste_balance || {};
      var effectsHtml = (tb.effects || []).map(function (ef) {
        return (
          '<div class="guide-card">' +
            '<div class="guide-card-head">' +
              '<span class="guide-card-title">' + esc(ef.factor) + "</span>" +
              '<span class="guide-card-effect">' + esc(ef.effect) + "</span>" +
            "</div>" +
            "<p>" + esc(ef.detail) + "</p>" +
          "</div>"
        );
      }).join("");
      var templatesHtml = (tb.templates || []).map(function (tm) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(tm.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(tm.ratio) + "</span>" +
            "<p>" + esc(tm.note) + "</p>" +
          "</div>"
        );
      }).join("");
      var colFix = esc(L("Hızlı Çözüm", "Quick Fix"));
      var troubleRows = (tb.troubleshooting || []).map(function (tr) {
        return "<tr><td><strong>" + esc(tr.problem) + '</strong></td><td data-label="' + colFix + '">' + esc(tr.fix) + "</td></tr>";
      }).join("");
      var techCards = (tb.techniques || []).map(function (tc) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(tc.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(tc.when || "") + "</span>" +
            "<p>" + esc(tc.detail || "") + "</p>" +
          "</div>"
        );
      }).join("");

      var iceCards = (tb.ice_guide || []).map(function (ic) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(ic.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(ic.dilution || "") + "</span>" +
            '<div class="inv-meta"><strong>' + esc(L("İdeal:", "Best for:")) + "</strong> " + esc(ic.best_for || "") + "</div>" +
            "<p>" + esc(ic.tip || "") + "</p>" +
          "</div>"
        );
      }).join("");
      var rimCards = (tb.rim_guide || []).map(function (rm) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(rm.name) + "</span>" +
            '<span class="guide-card-effect">' + esc(rm.ingredients || "") + "</span>" +
            '<div class="inv-meta"><strong>' + esc(L("İdeal:", "Best for:")) + "</strong> " + esc(rm.best_for || "") + "</div>" +
            "<p>" + esc(rm.tip || "") + "</p>" +
          "</div>"
        );
      }).join("");

      bodyHtml =
        (tb.golden_ratio ? '<div class="ratio-hero">' + esc(tb.golden_ratio) + "</div>" : "") +
        '<h3 class="guide-section-title">' + esc(t("guideBalEffects")) + "</h3>" +
        '<div class="guide-grid">' + effectsHtml + "</div>" +
        '<h3 class="guide-section-title">' + esc(t("guideBalTemplates")) + "</h3>" +
        '<div class="guide-grid">' + templatesHtml + "</div>" +
        '<h3 class="guide-section-title">' + esc(t("guideBalTrouble")) + "</h3>" +
        '<div class="table-scroll" style="margin-bottom:14px;"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Durum", "Issue")) + "</th><th>" + colFix + "</th></tr></thead><tbody>" + troubleRows + "</tbody></table></div>" +
        (iceCards
          ? '<details class="inv-accordion" open>' +
              '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(t("guideBalIce")) + '</span><span class="pill">' + esc(L((tb.ice_guide || []).length + " tip", (tb.ice_guide || []).length + " types")) + "</span></summary>" +
              '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + iceCards + "</div></div>" +
            "</details>"
          : "") +
        (rimCards
          ? '<details class="inv-accordion" open>' +
              '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(t("guideBalRim")) + '</span><span class="pill">' + esc(L((tb.rim_guide || []).length + " teknik", (tb.rim_guide || []).length + " styles")) + "</span></summary>" +
              '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + rimCards + "</div></div>" +
            "</details>"
          : "") +
        (techCards
          ? '<details class="inv-accordion">' +
              '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(t("guideBalTech")) + '</span><span class="pill">' + esc(L((tb.techniques || []).length + " teknik", (tb.techniques || []).length + " techniques")) + "</span></summary>" +
              '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + techCards + "</div></div>" +
            "</details>"
          : "");
    } else if (state.guideTab === "diy") {
      var diy = k.diy_guides || {};
      var syrupCards = (diy.syrups || []).map(function (sy) {
        return (
          '<div class="guide-card">' +
            '<div class="guide-card-head">' +
              '<span class="guide-card-title">' + esc(sy.title) + "</span>" +
              '<span class="pill pill-ok">' + esc(sy.shelf_life || "") + "</span>" +
            "</div>" +
            '<div class="guide-card-effect">' + esc(sy.ratio || "") + "</div>" +
            '<div class="inv-meta"><strong>' + esc(L("Malzemeler:", "Ingredients:")) + "</strong> " + (sy.ingredients || []).map(esc).join(", ") + "</div>" +
            '<ol class="guide-step-list">' + (sy.steps || []).map(function (st) { return "<li>" + esc(st) + "</li>"; }).join("") + "</ol>" +
            (sy.tip ? '<div class="inv-meta" style="margin-top:4px;"><strong>' + esc(t("guideWineTip")) + "</strong> " + esc(sy.tip) + "</div>" : "") +
          "</div>"
        );
      }).join("");

      var inf = diy.infusions || {};
      var colDur = esc(L("İdeal Süre", "Ideal Duration"));
      var colNote = esc(L("Not", "Note"));
      var infTimingRows = (inf.timing_table || []).map(function (row) {
        return "<tr><td><strong>" + esc(row.category) + "</strong><div class='inv-meta'>" + esc(row.examples || "") + '</div></td><td data-label="' + colDur + '">' + esc(row.duration) + '</td><td data-label="' + colNote + '">' + esc(row.note) + "</td></tr>";
      }).join("");
      var infCards = (inf.recipes || []).map(function (r) {
        return (
          '<div class="guide-card">' +
            '<div class="guide-card-head"><span class="guide-card-title">' + esc(r.name) + '</span><span class="pill">' + esc(r.duration || "") + "</span></div>" +
            '<div class="guide-card-effect">' + esc(r.ratio || "") + "</div>" +
            "<p>" + esc(r.note || "") + "</p>" +
          "</div>"
        );
      }).join("");

      var liq = diy.liqueurs || {};
      var liqCards = (liq.recipes || []).map(function (r) {
        return (
          '<div class="guide-card">' +
            '<span class="guide-card-title">' + esc(r.name) + "</span>" +
            '<div class="guide-card-effect">' + esc(r.ratio || "") + "</div>" +
            '<ol class="guide-step-list">' + (r.steps || []).map(function (st) { return "<li>" + esc(st) + "</li>"; }).join("") + "</ol>" +
          "</div>"
        );
      }).join("");

      var diyCountLabel = function (n) { return L(n + " tarif", n + " recipes"); };
      bodyHtml =
        '<details class="inv-accordion" open>' +
          '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(t("guideDiySyrups")) + '</span><span class="pill">' + esc(diyCountLabel((diy.syrups || []).length)) + "</span></summary>" +
          '<div class="inv-accordion-body"><div class="guide-grid" style="margin-bottom:0;">' + syrupCards + "</div></div>" +
        "</details>" +
        '<details class="inv-accordion">' +
          '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(t("guideDiyInfusions")) + '</span><span class="pill">' + esc(diyCountLabel((inf.recipes || []).length)) + "</span></summary>" +
          '<div class="inv-accordion-body">' +
            '<ul class="guide-step-list" style="margin-bottom:12px;">' + (inf.rules || []).map(function (rl) { return "<li>" + esc(rl) + "</li>"; }).join("") + "</ul>" +
            '<div class="table-scroll" style="margin-bottom:12px;"><table class="knowledge-table responsive-cards"><thead><tr><th>' + esc(L("Kategori", "Category")) + "</th><th>" + colDur + "</th><th>" + colNote + "</th></tr></thead><tbody>" + infTimingRows + "</tbody></table></div>" +
            '<div class="guide-grid" style="margin-bottom:0;">' + infCards + "</div>" +
          "</div>" +
        "</details>" +
        '<details class="inv-accordion">' +
          '<summary class="inv-accordion-head"><span class="inv-accordion-title"><span class="inv-accordion-chevron" aria-hidden="true">▸</span>' + esc(t("guideDiyLiqueurs")) + '</span><span class="pill">' + esc(diyCountLabel((liq.recipes || []).length)) + "</span></summary>" +
          '<div class="inv-accordion-body">' +
            '<div class="ratio-hero" style="margin-bottom:12px;">' +
              '<ul class="guide-step-list" style="margin:0;">' + (liq.steps_overview || []).map(function (st) { return "<li>" + esc(st) + "</li>"; }).join("") + "</ul>" +
            "</div>" +
            '<div class="guide-grid" style="margin-bottom:0;">' + liqCards + "</div>" +
          "</div>" +
        "</details>";
    } else if (state.guideTab === "shopping") {
      var topImpact = ((state.bootstrap && state.bootstrap.one_missing) || []).slice(0, 5);
      var impactHtml = "";
      if (topImpact.length) {
        impactHtml =
          '<div class="ratio-hero" style="margin-bottom:14px;">' +
            '<h3 class="guide-section-title" style="margin:0 0 8px;">' + esc(L("Senin Barına Göre En Çok Tarif Açanlar", "Highest-Impact Additions for Your Bar")) + "</h3>" +
            '<p class="inv-meta" style="margin:0 0 8px;">' + esc(t("guideShopIntro")) + "</p>" +
            topImpact.map(function (g) {
              var dispName = App.ingName(g.ingredient_name, g.ingredient_key);
              var inList = isInShoppingList(g.ingredient_key, g.ingredient_name) || isInShoppingList(g.ingredient_key, dispName);
              return (
                '<div class="guide-shop-row" style="margin-bottom:6px;background:var(--surface);">' +
                  '<div style="min-width:0;flex:1;">' +
                    '<div style="font-weight:700;font-size:0.9rem;">' + esc(dispName) + "</div>" +
                    '<div class="inv-meta">' + esc(t("guideShopUnlock", { n: g.unlock_count })) + "</div>" +
                  "</div>" +
                  '<button type="button" class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" data-guide-shop-name="' + esc(g.ingredient_name) + '" data-guide-shop-key="' + esc(g.ingredient_key || "") + '" data-guide-shop-cat="" ' + (inList ? "disabled" : "") + ">" +
                    esc(inList ? t("barInList") : L("+ Listeye Ekle", "+ Add to List")) +
                  "</button>" +
                "</div>"
              );
            }).join("") +
          "</div>";
      }

      var list = k.shopping_suggestions || [];
      var byTier = {};
      var tierOrder = [];
      list.forEach(function (entry) {
        var isObj = entry && typeof entry === "object";
        var tier = isObj && entry.tier ? entry.tier : L("Genel Öneriler", "General Picks");
        if (!byTier[tier]) {
          byTier[tier] = [];
          tierOrder.push(tier);
        }
        byTier[tier].push(isObj ? entry : { tier: tier, name: String(entry), ingredient_key: "", category: "", reason: "" });
      });

      bodyHtml = impactHtml + tierOrder.map(function (tier) {
        var rowsHtml = byTier[tier].slice().sort(function (a, b) {
          return compareTr(a.name, b.name);
        }).map(function (item) {
          var dispCat = item.category ? App.trCat(item.category) : "";
          var inList = isInShoppingList(item.ingredient_key, item.name);
          return (
            '<div class="guide-shop-row">' +
              '<div style="min-width:0;flex:1;">' +
                '<div style="font-weight:700;font-size:0.9rem;">' + esc(item.name) + "</div>" +
                '<div class="inv-meta">' + (dispCat ? esc(dispCat) + " · " : "") + esc(item.reason || "") + "</div>" +
              "</div>" +
              '<button type="button" class="btn btn-sm ' + (inList ? "" : "btn-primary") + '" data-guide-shop-name="' + esc(item.name) + '" data-guide-shop-key="' + esc(item.ingredient_key || "") + '" data-guide-shop-cat="' + esc(item.category || "") + '" ' + (inList ? "disabled" : "") + ">" +
                esc(inList ? t("barInList") : L("+ Listeye Ekle", "+ Add to List")) +
              "</button>" +
            "</div>"
          );
        }).join("");
        return '<h3 class="guide-section-title">' + esc(tier) + "</h3>" + rowsHtml;
      }).join("");
    } else if (state.guideTab === "party") {
      var allRecs = ((state.bootstrap && state.bootstrap.recipes) || []).slice().sort(function (a, b) {
        return compareTr(App.recName(a), App.recName(b));
      });
      var menuIds = (state.bootstrap && state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
      if (!Array.isArray(state.partyRecipeIds)) {
        state.partyRecipeIds = menuIds.length
          ? menuIds.slice()
          : allRecs.slice(0, 4).map(function (x) { return x.id; });
      }
      var selectedRecs = allRecs.filter(function (x) { return state.partyRecipeIds.indexOf(x.id) !== -1; });
      var guests = Math.max(2, Math.min(50, Number(state.partyGuests || 8)));
      var hours = Math.max(1, Math.min(6, Number(state.partyHours || 3)));
      var drinksPerGuest = 1.5 + Math.max(0, hours - 1) * 1.0;
      var totalDrinks = Math.round(guests * drinksPerGuest);
      var iceKg = Math.max(1, Math.ceil((totalDrinks * 0.14) * 2) / 2);
      var perRecipe = selectedRecs.length ? Math.ceil(totalDrinks / selectedRecs.length) : 0;

      var aggMap = {};
      selectedRecs.forEach(function (rec) {
        (rec.ingredients || []).forEach(function (ing) {
          if (ing.optional) return;
          var isSub = Boolean(ing.used_substitution || ing.substitution_configured);
          var key = String(ing.effective_key || ing.ingredient_key || ing.name || "").toLowerCase();
          var rawEffName = (isSub && (ing.effective_name || ing.substitution_target))
            ? (ing.effective_name || ing.substitution_target)
            : (ing.name || key);
          var effName = App.ingName(rawEffName, ing.effective_key || ing.ingredient_key);
          if (!key) return;
          if (!aggMap[key]) {
            aggMap[key] = {
              key: key,
              name: effName,
              rawName: rawEffName,
              totalMl: 0,
              countUses: 0,
              hasAbv: Number(ing.default_abv || 0) > 0,
              inStock: Boolean(ing.in_stock),
              isSubstituted: isSub
            };
          } else {
            aggMap[key].inStock = aggMap[key].inStock && Boolean(ing.in_stock);
            aggMap[key].isSubstituted = aggMap[key].isSubstituted || isSub;
          }
          var volCl = Number(ing.amount_cl || 0) + Number(ing.top_up_cl || 0);
          if (volCl > 0) aggMap[key].totalMl += volCl * 10 * perRecipe;
          else aggMap[key].countUses += perRecipe;
        });
      });

      var aggKeysSorted = Object.keys(aggMap).sort(function (a, b) {
        return compareTr(aggMap[a].name, aggMap[b].name);
      });

      var missingForShop = [];
      var ingRowsHtml = aggKeysSorted.map(function (kId) {
        var entry = aggMap[kId];
        var inList = isInShoppingList(entry.key, entry.rawName) || isInShoppingList(entry.key, entry.name);
        if (!entry.inStock && !inList) missingForShop.push(entry);
        var amtText = "";
        if (entry.totalMl > 0) {
          var roundedMl = Math.round(entry.totalMl);
          amtText = state.unit === "cl" ? (formatNumber(roundedMl / 10) + " cl") : (roundedMl + " ml");
          if (entry.hasAbv && roundedMl >= 200) {
            amtText += " (~" + Math.ceil(roundedMl / 700) + " " + t("guidePartyUnitBottle") + ")";
          } else if ((kId === "limon_suyu" || kId === "lime_suyu") && roundedMl > 0) {
            amtText += " (~" + Math.ceil(roundedMl / 30) + " " + t("guidePartyUnitLemon") + ")";
          }
        } else {
          amtText = entry.countUses + " " + App.trUnit("porsiyon");
        }
        var statusPill = entry.inStock
          ? '<span class="pill pill-ok">' + esc(t("guidePartyInStock")) + "</span>"
          : (inList ? '<span class="pill">' + esc(t("barInList")) + "</span>" : '<span class="pill pill-warn">' + esc(t("guidePartyMissing")) + "</span>");
        return (
          '<div class="party-ing-row ' + (entry.inStock ? "" : "missing") + '">' +
            '<div style="min-width:0;flex:1;"><strong>' + esc(entry.name) + '</strong><div class="inv-meta">' + esc(amtText) + "</div></div>" +
            statusPill +
          "</div>"
        );
      }).join("");

      var pq = normalizeSearchText((state.partySearch || "").trim());
      var pickerHtml = allRecs.map(function (rec) {
        var checked = state.partyRecipeIds.indexOf(rec.id) !== -1;
        var dispName = App.recName(rec);
        var searchHay = normalizeSearchText(dispName + " " + (rec.name || ""));
        var hiddenAttr = (pq && searchHay.indexOf(pq) === -1) ? ' style="display:none;"' : "";
        return (
          '<label class="menu-picker-item" data-party-item-name="' + esc(searchHay) + '"' + hiddenAttr + ">" +
            '<input type="checkbox" data-party-rid="' + esc(rec.id) + '" ' + (checked ? "checked" : "") + ">" +
            '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(dispName) + "</span>" +
          "</label>"
        );
      }).join("");

      bodyHtml =
        '<div class="party-controls-grid">' +
          '<label class="field"><span>' + esc(t("guidePartyGuests")) + ' (2–50): <strong id="partyGuestsVal">' + guests + '</strong></span><input id="partyGuestsInput" type="range" min="2" max="50" step="1" value="' + guests + '" style="accent-color:var(--accent);"></label>' +
          '<label class="field"><span>' + esc(t("guidePartyHours")) + ' (1–6): <strong id="partyHoursVal">' + hours + '</strong></span><input id="partyHoursInput" type="range" min="1" max="6" step="1" value="' + hours + '" style="accent-color:var(--accent);"></label>' +
        "</div>" +
        '<div class="party-kpi-strip">' +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + totalDrinks + '</span><span class="bar-stat-label">' + esc(t("guidePartyDrinksKpi")) + "</span></div>" +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + iceKg + " " + esc(t("guidePartyUnitKg")) + '</span><span class="bar-stat-label">' + esc(t("guidePartyIceKpi")) + "</span></div>" +
          '<div class="bar-stat-tile"><span class="bar-stat-val">' + selectedRecs.length + '</span><span class="bar-stat-label">' + esc(L("Seçili Tarif (" + perRecipe + "/adet)", "Selected Recipes (" + perRecipe + " each)")) + "</span></div>" +
        "</div>" +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">' +
          '<h3 class="guide-section-title" style="margin:0;">' + esc(t("guidePartyPickTitle")) + " (A → Z)</h3>" +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            (menuIds.length ? '<button id="btnPartyUseMenu" class="btn btn-sm" type="button">' + esc(t("guidePartyUseMenu")) + " (" + menuIds.length + ")</button>" : "") +
            '<button id="btnPartyPushToMenu" class="btn btn-sm btn-primary" type="button"' + (selectedRecs.length === 0 ? " disabled" : "") + ">" + esc(L("Seçilenleri Misafir Menüsü Yap →", "Send to Guest Menu →")) + "</button>" +
          "</div>" +
        "</div>" +
        '<div class="picker-search-wrap"><input id="partyRecipeSearch" class="search-input" type="search" placeholder="' + esc(t("guidePartyPickPh")) + '" value="' + esc(state.partySearch || "") + '"></div>' +
        '<div class="party-recipe-picker">' + pickerHtml + "</div>" +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">' +
          '<h3 class="guide-section-title" style="margin:0;">' + esc(t("guidePartyListTitle")) + "</h3>" +
          '<button id="btnPartyAddMissing" class="btn btn-primary btn-sm" type="button"' + (missingForShop.length === 0 ? " disabled" : "") + ">" + esc(t("guidePartyAddAll")) + " (" + missingForShop.length + ")</button>" +
        "</div>" +
        '<div class="party-ing-list">' +
          (ingRowsHtml || '<div class="empty-state">' + esc(t("guidePartyEmpty")) + "</div>") +
        "</div>";
    }

    body.innerHTML = tabsHtml + bodyHtml;
    if (state.guideTab === "gintonic") {
      renderGuideGtResults();
    }

    body.querySelectorAll("[data-guide-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.guideTab = btn.getAttribute("data-guide-tab");
        renderGuidePage();
      });
    });

    body.querySelectorAll("details[data-wine-country]").forEach(function (det) {
      det.addEventListener("toggle", function () {
        state.openWineCountries[det.getAttribute("data-wine-country")] = det.open;
      });
    });

    body.querySelectorAll("details[data-wine-sub]").forEach(function (det) {
      det.addEventListener("toggle", function () {
        if (!state.openWineSubsections) state.openWineSubsections = {};
        state.openWineSubsections[det.getAttribute("data-wine-sub")] = det.open;
      });
    });

    var jumpToWineRegion = function (rid) {
      if (!rid) return;
      var card = document.getElementById("wine-region-" + rid);
      if (!card) return;
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.remove("wine-region-highlight");
      void card.offsetWidth;
      card.classList.add("wine-region-highlight");
      window.setTimeout(function () {
        card.classList.remove("wine-region-highlight");
      }, 1200);
    };

    body.querySelectorAll("[data-map-region]").forEach(function (el) {
      el.addEventListener("click", function () {
        jumpToWineRegion(el.getAttribute("data-map-region"));
      });
    });

    body.querySelectorAll("[data-map-jump]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        jumpToWineRegion(btn.getAttribute("data-map-jump"));
      });
    });

    var gtSearch = document.getElementById("guideGtSearch");
    if (gtSearch) {
      gtSearch.addEventListener("input", function (ev) {
        state.guideGtQuery = ev.target.value;
        renderGuideGtResults();
      });
    }

    body.querySelectorAll("[data-guide-shop-name]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        addToShoppingList(
          btn.getAttribute("data-guide-shop-key") || "",
          btn.getAttribute("data-guide-shop-name") || "",
          btn.getAttribute("data-guide-shop-cat") || ""
        );
      });
    });

    var pSearch = document.getElementById("partyRecipeSearch");
    if (pSearch) {
      pSearch.addEventListener("input", function () {
        var q = normalizeSearchText(pSearch.value.trim());
        state.partySearch = pSearch.value;
        body.querySelectorAll("[data-party-item-name]").forEach(function (lbl) {
          var nm = lbl.getAttribute("data-party-item-name") || "";
          lbl.style.display = (!q || nm.indexOf(q) !== -1) ? "" : "none";
        });
      });
    }

    var pGuests = document.getElementById("partyGuestsInput");
    if (pGuests) {
      pGuests.addEventListener("change", function () {
        state.partyGuests = Number(pGuests.value || 8);
        renderGuidePage();
      });
      pGuests.addEventListener("input", function () {
        var lbl = document.getElementById("partyGuestsVal");
        if (lbl) lbl.textContent = pGuests.value;
      });
    }
    var pHours = document.getElementById("partyHoursInput");
    if (pHours) {
      pHours.addEventListener("change", function () {
        state.partyHours = Number(pHours.value || 3);
        renderGuidePage();
      });
      pHours.addEventListener("input", function () {
        var lbl = document.getElementById("partyHoursVal");
        if (lbl) lbl.textContent = pHours.value;
      });
    }
    var pMenuBtn = document.getElementById("btnPartyUseMenu");
    if (pMenuBtn) {
      pMenuBtn.addEventListener("click", function () {
        var mIds = (state.bootstrap && state.bootstrap.menu && state.bootstrap.menu.recipe_ids) || [];
        if (mIds.length) {
          state.partyRecipeIds = mIds.slice();
          showToast(L("Menüdeki " + mIds.length + " tarif seçildi", "Loaded " + mIds.length + " recipes from Guest Menu"));
          renderGuidePage();
        }
      });
    }
    var pPushBtn = document.getElementById("btnPartyPushToMenu");
    if (pPushBtn) {
      pPushBtn.addEventListener("click", function () {
        var ids = (state.partyRecipeIds || []).slice();
        if (!ids.length) {
          showToast(t("guidePartyEmpty"));
          return;
        }
        var curMenu = (state.bootstrap && state.bootstrap.menu) || {};
        pPushBtn.disabled = true;
        apiFetch("./api/menu", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: curMenu.title || "Bu Akşamın Menüsü",
            subtitle: curMenu.subtitle || "",
            title_en: curMenu.title_en || "",
            subtitle_en: curMenu.subtitle_en || "",
            theme_style: curMenu.theme_style || "speakeasy",
            custom_guest_url: curMenu.custom_guest_url || "",
            ordering_enabled: curMenu.ordering_enabled !== false,
            recipe_ids: ids
          })
        }).then(function (res) {
          state.bootstrap.menu = res.menu;
          state.bootstrap.guest_menu_url = res.guest_menu_url;
          state.bootstrap.qr_svg = res.qr_svg;
          pPushBtn.disabled = false;
          showToast(L(ids.length + " kokteyl Misafir Menüsüne aktarıldı!", ids.length + " cocktails sent to Guest Menu!"));
          App.openMenuModal();
        }).catch(function (e) {
          pPushBtn.disabled = false;
          showToast(e.message);
        });
      });
    }
    body.querySelectorAll("[data-party-rid]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var rid = cb.getAttribute("data-party-rid");
        var list = Array.isArray(state.partyRecipeIds) ? state.partyRecipeIds.slice() : [];
        var idx = list.indexOf(rid);
        if (cb.checked && idx === -1) list.push(rid);
        if (!cb.checked && idx !== -1) list.splice(idx, 1);
        state.partyRecipeIds = list;
        renderGuidePage();
      });
    });
    var pAddMissing = document.getElementById("btnPartyAddMissing");
    if (pAddMissing) {
      pAddMissing.addEventListener("click", function () {
        var allRecs2 = (state.bootstrap && state.bootstrap.recipes) || [];
        var sel2 = allRecs2.filter(function (x) { return (state.partyRecipeIds || []).indexOf(x.id) !== -1; });
        var seen = {};
        var toAdd = [];
        sel2.forEach(function (rec) {
          (rec.ingredients || []).forEach(function (ing) {
            if (ing.optional || ing.in_stock) return;
            var k2 = String(ing.ingredient_key || ing.name || "").toLowerCase();
            if (!k2 || seen[k2] || isInShoppingList(ing.ingredient_key, ing.name)) return;
            seen[k2] = true;
            toAdd.push({ ingredient_key: ing.ingredient_key || "", name: ing.name || "" });
          });
        });
        if (!toAdd.length) return;
        pAddMissing.disabled = true;
        var chain = Promise.resolve();
        toAdd.forEach(function (item) {
          chain = chain.then(function () {
            return apiFetch("./api/shopping", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(item)
            });
          });
        });
        chain.then(function () {
          showToast(t("guidePartyAddedToast", { n: toAdd.length }));
          return App.loadBootstrap();
        }).catch(function (e) {
          pAddMissing.disabled = false;
          showToast(e.message);
        });
      });
    }
  }


  App.renderGuideGtResults = renderGuideGtResults;
  App.renderGuidePage = renderGuidePage;
})(window.BarOS = window.BarOS || {});
