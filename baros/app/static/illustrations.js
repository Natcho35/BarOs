/* BarOS — Bespoke Inline SVG Cocktail Glass Illustrations + Photo Fallback */
(function (global) {
  "use strict";

  var _gid = 0;

  function safeHex(val, fallback) {
    if (typeof val === "string" && /^#[0-9a-fA-F]{3,8}$/.test(val.trim())) {
      return val.trim();
    }
    return fallback;
  }

  function escAttr(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function glassGeometry(type) {
    switch (type) {
      case "coupe":
        return {
          clip: "M30,44 C30,82 48,94 60,94 C72,94 90,82 90,44 Z",
          outline: "M29,43 C29,83 47,95 60,95 C73,95 91,83 91,43",
          stem: '<line x1="60" y1="95" x2="60" y2="140" stroke="var(--glass-stroke)" stroke-width="2.6" stroke-linecap="round"/>' +
                '<ellipse cx="60" cy="142" rx="22" ry="4.5" fill="none" stroke="var(--glass-stroke)" stroke-width="2.4"/>',
          liqY: 50,
          liqH: 46,
          rimY: 43,
          rimL: 29,
          rimR: 91,
          foamY: 50,
          foamX: 32,
          foamW: 56,
          shine: "M39,50 C40,70 46,80 51,85",
          gx: 88,
          gy: 44
        };
      case "margarita":
        return {
          clip: "M22,42 L98,42 C96,62 80,68 72,72 C72,88 67,95 60,95 C53,95 48,88 48,72 C40,68 24,62 22,42 Z",
          outline: "M21,41 L99,41 C97,62 81,69 73,73 C73,88 68,95 60,95 C52,95 47,88 47,73 C39,69 23,62 21,41",
          stem: '<line x1="60" y1="95" x2="60" y2="140" stroke="var(--glass-stroke)" stroke-width="2.6"/>' +
                '<ellipse cx="60" cy="142" rx="22" ry="4.5" fill="none" stroke="var(--glass-stroke)" stroke-width="2.4"/>',
          liqY: 47,
          liqH: 50,
          rimY: 41,
          rimL: 21,
          rimR: 99,
          foamY: 48,
          foamX: 25,
          foamW: 70,
          shine: "M32,48 C34,60 41,65 49,69",
          gx: 95,
          gy: 42
        };
      case "flute":
        return {
          clip: "M46,24 L74,24 L71,88 C70,97 66,102 60,102 C54,102 50,97 49,88 Z",
          outline: "M45,23 L48,88 C49,97 54,103 60,103 C66,103 71,97 72,88 L75,23",
          stem: '<line x1="60" y1="103" x2="60" y2="142" stroke="var(--glass-stroke)" stroke-width="2.4"/>' +
                '<ellipse cx="60" cy="143" rx="18" ry="4" fill="none" stroke="var(--glass-stroke)" stroke-width="2.2"/>',
          liqY: 36,
          liqH: 68,
          rimY: 23,
          rimL: 45,
          rimR: 75,
          foamY: 36,
          foamX: 46,
          foamW: 28,
          shine: "M51,32 L53,86",
          gx: 73,
          gy: 24
        };
      case "wine":
        return {
          clip: "M34,34 L86,34 C90,64 82,92 60,94 C38,92 30,64 34,34 Z",
          outline: "M34,33 C29,65 37,93 60,95 C83,93 91,65 86,33",
          stem: '<line x1="60" y1="95" x2="60" y2="140" stroke="var(--glass-stroke)" stroke-width="2.5"/>' +
                '<ellipse cx="60" cy="142" rx="22" ry="4.5" fill="none" stroke="var(--glass-stroke)" stroke-width="2.3"/>',
          liqY: 46,
          liqH: 50,
          rimY: 33,
          rimL: 34,
          rimR: 86,
          foamY: 46,
          foamX: 35,
          foamW: 50,
          shine: "M41,44 C39,65 44,79 51,86",
          gx: 84,
          gy: 35
        };
      case "hurricane":
        return {
          clip: "M39,24 C34,42 46,56 42,74 C36,96 42,118 60,120 C78,118 84,96 78,74 C74,56 86,42 81,24 Z",
          outline: "M38,23 C33,42 45,56 41,74 C35,97 41,119 60,121 C79,119 85,97 79,74 C75,56 87,42 82,23",
          stem: '<line x1="60" y1="121" x2="60" y2="141" stroke="var(--glass-stroke)" stroke-width="2.8"/>' +
                '<ellipse cx="60" cy="143" rx="20" ry="4.5" fill="none" stroke="var(--glass-stroke)" stroke-width="2.3"/>',
          liqY: 34,
          liqH: 88,
          rimY: 23,
          rimL: 38,
          rimR: 82,
          foamY: 34,
          foamX: 39,
          foamW: 42,
          shine: "M45,38 C46,56 49,64 46,80 C43,96 46,107 51,112",
          gx: 80,
          gy: 24
        };
      case "rocks":
        return {
          clip: "M31,56 L89,56 L85,130 C84,135 80,137 75,137 L45,137 C40,137 36,135 35,130 Z",
          outline: "M30,55 L34,131 C35,136 40,139 45,139 L75,139 C80,139 85,136 86,131 L90,55",
          stem: '<path d="M35,130 L85,130 L85,134 C84,137 80,138 75,138 L45,138 C40,138 36,137 35,134 Z" fill="var(--glass-shine)" opacity="0.28"/>',
          liqY: 70,
          liqH: 64,
          rimY: 55,
          rimL: 30,
          rimR: 90,
          foamY: 70,
          foamX: 32,
          foamW: 56,
          shine: "M39,65 L41,122",
          gx: 86,
          gy: 56
        };
      case "raki":
        return {
          clip: "M41,23 L79,23 C79,52 76,68 76,94 L76,125 C76,129 73,131 69,131 L51,131 C47,131 44,129 44,125 L44,94 C44,68 41,52 41,23 Z",
          outline: "M40,22 C40,52 43,68 43,94 L43,134 C43,138 46,141 51,141 L69,141 C74,141 77,138 77,134 L77,94 C77,68 80,52 80,22",
          stem: '<path d="M44,124 L76,124 L76,134 C76,137 73,139 69,139 L51,139 C47,139 44,137 44,134 Z" fill="var(--glass-shine)" opacity="0.34"/>' +
                '<line x1="45" y1="125" x2="75" y2="125" stroke="var(--glass-shine)" stroke-width="1.4" opacity="0.6"/>',
          liqY: 36,
          liqH: 90,
          rimY: 22,
          rimL: 40,
          rimR: 80,
          foamY: 36,
          foamX: 42,
          foamW: 36,
          shine: "M47,33 C47,56 49,74 49,116",
          gx: 78,
          gy: 24
        };
      case "beer":
        return {
          clip: "M37,23 L83,23 C87,38 89,52 87,66 C84,84 78,108 77,129 C77,132 74,134 70,134 L50,134 C46,134 43,132 43,129 C42,108 36,84 33,66 C31,52 33,38 37,23 Z",
          outline: "M36,22 C32,38 30,52 32,66 C35,84 41,108 42,133 C42,137 45,140 50,140 L70,140 C75,140 78,137 78,133 C79,108 85,84 88,66 C90,52 88,38 84,22",
          stem: '<path d="M43,130 L77,130 L77,134 C77,137 74,139 70,139 L50,139 C46,139 43,137 43,134 Z" fill="var(--glass-shine)" opacity="0.3"/>',
          liqY: 36,
          liqH: 96,
          rimY: 22,
          rimL: 36,
          rimR: 84,
          foamY: 36,
          foamX: 34,
          foamW: 52,
          shine: "M41,34 C38,54 41,72 47,118",
          gx: 82,
          gy: 24
        };
      case "mug":
        return {
          clip: "M31,47 L83,47 L80,131 C80,135 76,137 71,137 L43,137 C38,137 34,135 34,131 Z",
          outline: "M30,46 L33,131 C33,136 37,139 43,139 L71,139 C77,139 81,136 81,131 L84,46",
          stem: '<path d="M84,60 C104,60 104,112 81,112" fill="none" stroke="#C87544" stroke-width="5.5" stroke-linecap="round"/>' +
                '<path d="M85,62 C100,62 100,110 82,110" fill="none" stroke="#E8A276" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>' +
                '<line x1="29" y1="46" x2="85" y2="46" stroke="#C87544" stroke-width="3.6" stroke-linecap="round"/>' +
                '<path d="M34,131 L80,131 L80,135 C79,137 75,139 71,139 L43,139 C39,139 35,137 34,135 Z" fill="#C87544" opacity="0.42"/>',
          liqY: 56,
          liqH: 76,
          rimY: 46,
          rimL: 29,
          rimR: 85,
          foamY: 56,
          foamX: 32,
          foamW: 50,
          shine: "M39,58 L41,123",
          gx: 80,
          gy: 47
        };
      case "shot":
        return {
          clip: "M39,67 L81,67 L77,121 C76,123 74,124 71,124 L49,124 C46,124 44,123 43,121 Z",
          outline: "M38,66 L43,133 C43,137 46,139 50,139 L70,139 C74,139 77,137 77,133 L82,66",
          stem: '<path d="M43,118 L77,118 L76,133 C76,136 73,138 70,138 L50,138 C47,138 44,136 44,133 Z" fill="var(--glass-shine)" opacity="0.38"/>' +
                '<line x1="44" y1="119" x2="76" y2="119" stroke="var(--glass-shine)" stroke-width="1.5" opacity="0.65"/>',
          liqY: 76,
          liqH: 46,
          rimY: 66,
          rimL: 38,
          rimR: 82,
          foamY: 76,
          foamX: 40,
          foamW: 40,
          shine: "M45,74 L48,113",
          gx: 80,
          gy: 67
        };
      case "tiki":
        return {
          clip: "M37,31 L83,31 L84,54 L79,66 L83,82 L79,131 C79,135 75,137 70,137 L50,137 C45,137 41,135 41,131 L37,82 L41,66 L36,54 Z",
          outline: "M36,30 L35,54 L40,66 L36,82 L40,131 C40,136 45,139 50,139 L70,139 C75,139 80,136 80,131 L84,82 L80,66 L85,54 L84,30",
          stem: '<path d="M41,72 L50,82 L60,72 L70,82 L79,72" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.8" stroke-linejoin="round"/>' +
                '<path d="M44,98 L52,107 L60,98 L68,107 L76,98" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.8" stroke-linejoin="round"/>' +
                '<path d="M44,129 L76,129 L76,134 C76,136 73,138 70,138 L50,138 C47,138 44,136 44,134 Z" fill="var(--glass-shine)" opacity="0.24"/>',
          liqY: 42,
          liqH: 90,
          rimY: 30,
          rimL: 36,
          rimR: 84,
          foamY: 42,
          foamX: 38,
          foamW: 44,
          shine: "M43,40 L44,124",
          gx: 82,
          gy: 31
        };
      case "highball":
      default:
        return {
          clip: "M37,24 L83,24 L80,134 C80,137 77,139 73,139 L47,139 C43,139 40,137 40,134 Z",
          outline: "M36,23 L39,134 C39,138 43,141 47,141 L73,141 C77,141 81,138 81,134 L84,23",
          stem: '<path d="M40,131 L80,131 L80,136 C79,138 76,139 73,139 L47,139 C44,139 41,138 40,136 Z" fill="var(--glass-shine)" opacity="0.28"/>',
          liqY: 38,
          liqH: 96,
          rimY: 23,
          rimL: 36,
          rimR: 84,
          foamY: 38,
          foamX: 37,
          foamW: 46,
          shine: "M44,34 L46,124",
          gx: 82,
          gy: 24
        };
    }
  }

  function renderIce(type, g) {
    if (type === "big_cube") {
      return '<rect x="44" y="' + (g.liqY + 12) + '" width="32" height="32" rx="6" fill="rgba(255,255,255,0.28)" stroke="rgba(255,255,255,0.52)" stroke-width="1.2" transform="rotate(-7 60 ' + (g.liqY + 28) + ')"/>';
    }
    if (type === "crushed") {
      var dots = "";
      var base = g.liqY + 6;
      var pts = [[43,0],[55,4],[67,1],[73,10],[48,14],[60,18],[70,24],[45,28],[56,34],[66,38],[51,45]];
      for (var i = 0; i < pts.length; i++) {
        dots += '<rect x="' + pts[i][0] + '" y="' + (base + pts[i][1]) + '" width="9" height="8" rx="2" fill="rgba(255,255,255,0.3)" transform="rotate(' + ((i * 19) % 45) + ' ' + pts[i][0] + ' ' + (base + pts[i][1]) + ')"/>';
      }
      return dots;
    }
    if (type === "cubes") {
      var y = g.liqY + 6;
      return (
        '<rect x="44" y="' + y + '" width="17" height="17" rx="4" fill="rgba(255,255,255,0.26)" stroke="rgba(255,255,255,0.46)" stroke-width="1" transform="rotate(-12 52 ' + (y + 8) + ')"/>' +
        '<rect x="61" y="' + (y + 10) + '" width="16" height="16" rx="4" fill="rgba(255,255,255,0.24)" stroke="rgba(255,255,255,0.44)" stroke-width="1" transform="rotate(14 69 ' + (y + 18) + ')"/>' +
        '<rect x="47" y="' + (y + 28) + '" width="16" height="16" rx="4" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.4)" stroke-width="1" transform="rotate(8 55 ' + (y + 36) + ')"/>'
      );
    }
    return "";
  }

  function renderGarnish(garnish, x, y) {
    switch (garnish) {
      case "lemon_wheel":
        return '<g transform="translate(' + x + ',' + y + ')">' +
          '<circle r="13" fill="#F2CE3D" stroke="#C99E12" stroke-width="1.4"/>' +
          '<circle r="10.2" fill="#FFF7C7"/>' +
          '<circle r="8.8" fill="#F5D957"/>' +
          '<path d="M0,-8 L0,8 M-8,0 L8,0 M-6,-6 L6,6 M-6,6 L6,-6" stroke="#FFF7C7" stroke-width="1.2"/></g>';
      case "lime_wedge":
        return '<g transform="translate(' + x + ',' + y + ') rotate(-18)">' +
          '<path d="M-12,3 A13,13 0 0,1 12,3 Z" fill="#4BA344" stroke="#2D6E28" stroke-width="1.3"/>' +
          '<path d="M-9.5,2.5 A10,10 0 0,1 9.5,2.5 Z" fill="#D5F2B8"/>' +
          '<path d="M0,2 L-5,-5 M0,2 L5,-5 M0,2 L0,-7" stroke="#4BA344" stroke-width="1"/></g>';
      case "orange_slice":
        return '<g transform="translate(' + x + ',' + y + ')">' +
          '<circle r="14" fill="#EB761E" stroke="#B34A0E" stroke-width="1.4"/>' +
          '<circle r="11" fill="#FFE8C2"/>' +
          '<circle r="9.4" fill="#F58D2E"/>' +
          '<path d="M0,-9 L0,9 M-9,0 L9,0 M-6,-6 L6,6 M-6,6 L6,-6" stroke="#FFE8C2" stroke-width="1.2"/></g>';
      case "grapefruit":
        return '<g transform="translate(' + x + ',' + y + ')">' +
          '<circle r="14" fill="#E8A26B" stroke="#B86B43" stroke-width="1.4"/>' +
          '<circle r="11" fill="#FFF0E3"/>' +
          '<circle r="9.4" fill="#E8626B"/>' +
          '<path d="M0,-9 L0,9 M-9,0 L9,0 M-6,-6 L6,6 M-6,6 L6,-6" stroke="#FFF0E3" stroke-width="1.2"/></g>';
      case "mint":
        return '<g transform="translate(' + (x - 16) + ',' + (y - 2) + ')">' +
          '<path d="M0,10 C-10,-4 -4,-16 6,-18 C8,-8 6,4 0,10 Z" fill="#3B9B5E" stroke="#1F5C35" stroke-width="1.1"/>' +
          '<path d="M2,10 C12,0 16,-10 10,-20 C2,-14 0,-2 2,10 Z" fill="#52BA74" stroke="#1F5C35" stroke-width="1.1"/></g>';
      case "cherry":
        return '<g transform="translate(' + (x - 10) + ',' + (y + 2) + ')">' +
          '<path d="M0,0 Q6,-18 14,-22" fill="none" stroke="#4D241C" stroke-width="1.6"/>' +
          '<circle cx="0" cy="4" r="7" fill="#B81D38" stroke="#6E0D1F" stroke-width="1"/>' +
          '<circle cx="-2" cy="2" r="2" fill="rgba(255,255,255,0.45)"/></g>';
      case "cucumber":
        return '<g transform="translate(' + (x - 4) + ',' + (y + 2) + ')">' +
          '<circle r="13" fill="#469650" stroke="#285E2F" stroke-width="1.3"/>' +
          '<circle r="10.2" fill="#DDF2D8"/>' +
          '<circle r="5" fill="#B4DBAB"/></g>';
      case "rosemary":
        return '<g transform="translate(' + (x - 14) + ',' + (y - 2) + ') rotate(18)">' +
          '<line x1="0" y1="22" x2="0" y2="-18" stroke="#42693E" stroke-width="1.8"/>' +
          '<path d="M0,-12 L-8,-18 M0,-12 L8,-18 M0,-4 L-9,-9 M0,-4 L9,-9 M0,4 L-8,-1 M0,4 L8,-1" stroke="#5D8C54" stroke-width="2.2" stroke-linecap="round"/></g>';
      case "pineapple":
        return '<g transform="translate(' + (x - 2) + ',' + (y - 4) + ') rotate(12)">' +
          '<path d="M-8,12 L0,-16 L8,12 Z" fill="#F2C63D" stroke="#BA8D16" stroke-width="1.2"/>' +
          '<path d="M-12,-4 L-4,-12 L-10,-20 M4,-12 L12,-18" stroke="#3C8C48" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>';
      case "celery":
        return '<g transform="translate(' + (x - 8) + ',' + (y - 2) + ') rotate(14)">' +
          '<rect x="-4" y="-22" width="8" height="44" rx="3" fill="#78B55B" stroke="#477333" stroke-width="1.2"/>' +
          '<path d="M0,-22 C-9,-28 -10,-36 -2,-35 M0,-22 C9,-28 10,-36 2,-35" fill="#5D9943"/></g>';
      case "jalapeno":
        return '<g transform="translate(' + (x - 4) + ',' + (y + 2) + ')">' +
          '<circle r="10" fill="#2F7D3E" stroke="#194A22" stroke-width="1.3"/>' +
          '<circle r="7" fill="#7BC269"/>' +
          '<circle cx="-2" cy="-2" r="1.4" fill="#F5E9B8"/>' +
          '<circle cx="2" cy="2" r="1.4" fill="#F5E9B8"/></g>';
      case "coffee_beans":
        return '<g transform="translate(60,' + (y + 6) + ')">' +
          '<ellipse cx="-7" cy="0" rx="5.5" ry="3.6" fill="#472818" transform="rotate(-18 -7 0)"/>' +
          '<ellipse cx="5" cy="2" rx="5.5" ry="3.6" fill="#3B2012" transform="rotate(22 5 2)"/>' +
          '<ellipse cx="-1" cy="7" rx="5" ry="3.2" fill="#59321E" transform="rotate(5 -1 7)"/></g>';
      case "olive":
        return '<g transform="translate(' + (x - 8) + ',' + (y + 4) + ') rotate(28)">' +
          '<line x1="0" y1="-20" x2="0" y2="16" stroke="#D9C398" stroke-width="1.6" stroke-linecap="round"/>' +
          '<ellipse cx="0" cy="1" rx="6.5" ry="8.5" fill="#7D9B45" stroke="#475E21" stroke-width="1.2"/>' +
          '<circle cx="0" cy="6" r="2.6" fill="#C93B2B"/>' +
          '<circle cx="-2.2" cy="-2" r="1.6" fill="rgba(255,255,255,0.35)"/></g>';
      case "strawberry":
        return '<g transform="translate(' + (x - 4) + ',' + (y - 2) + ') rotate(12)">' +
          '<path d="M0,-6 C9,-6 11,4 0,14 C-11,4 -9,-6 0,-6 Z" fill="#D93654" stroke="#8C1A31" stroke-width="1.2"/>' +
          '<path d="M-7,-6 C-3,-11 0,-7 0,-11 C0,-7 3,-11 7,-6 C3,-4 -3,-4 -7,-6 Z" fill="#3B8F4E" stroke="#1E522A" stroke-width="0.9"/>' +
          '<circle cx="-3" cy="1" r="0.9" fill="#FDE293"/>' +
          '<circle cx="3" cy="1" r="0.9" fill="#FDE293"/>' +
          '<circle cx="0" cy="5" r="0.9" fill="#FDE293"/>' +
          '<circle cx="-2" cy="8" r="0.8" fill="#FDE293"/>' +
          '<circle cx="2" cy="8" r="0.8" fill="#FDE293"/></g>';
      default:
        return "";
    }
  }

  function renderCocktailSvg(visual, title) {
    var v = visual || {};
    var g = glassGeometry(v.glass || "rocks");
    var colors = Array.isArray(v.colors) && v.colors.length ? v.colors : ["#D99B26", "#9E5E12"];
    var c1 = safeHex(colors[0], "#D99B26");
    var c2 = safeHex(colors[1] || colors[0], c1);
    var id = "baros-g-" + (++_gid);
    var clipId = id + "-c";

    var gradStops = v.layered
      ? '<stop offset="0%" stop-color="' + c1 + '"/>' +
        '<stop offset="52%" stop-color="' + c1 + '"/>' +
        '<stop offset="86%" stop-color="' + c2 + '"/>' +
        '<stop offset="100%" stop-color="' + c2 + '"/>'
      : '<stop offset="0%" stop-color="' + c1 + '"/>' +
        '<stop offset="100%" stop-color="' + c2 + '"/>';

    var rimSvg = "";
    if (v.rim === "salt" || v.rim === "sugar") {
      var rimColor = v.rim === "salt" ? "#F7F7F2" : "#FFEFCF";
      rimSvg = '<line x1="' + g.rimL + '" y1="' + g.rimY + '" x2="' + g.rimR + '" y2="' + g.rimY + '" stroke="' + rimColor + '" stroke-width="4.2" stroke-linecap="round" stroke-dasharray="2.5 2"/>';
    }

    var foamSvg = v.foam
      ? '<rect x="' + g.foamX + '" y="' + (g.foamY - 4) + '" width="' + g.foamW + '" height="10" rx="5" fill="rgba(255,250,242,0.88)"/>'
      : "";

    var garnishSvg = renderGarnish(v.garnish || "none", g.gx, g.gy);
    var iceSvg = renderIce(v.ice || "none", g);
    var fallbackLabel = (global.BarOS && typeof global.BarOS.t === "function") ? global.BarOS.t("cocktailFallback") : "Kokteyl";
    var ariaLabel = escAttr(title || fallbackLabel);

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 156" role="img" aria-label="' + ariaLabel + '">' +
        '<defs>' +
          '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + gradStops + '</linearGradient>' +
          '<clipPath id="' + clipId + '"><path d="' + g.clip + '"/></clipPath>' +
        '</defs>' +
        '<ellipse cx="60" cy="147" rx="28" ry="4" fill="rgba(0,0,0,0.16)"/>' +
        '<g clip-path="url(#' + clipId + ')">' +
          '<rect x="18" y="' + g.liqY + '" width="84" height="' + (g.liqH + 16) + '" fill="url(#' + id + ')"/>' +
          iceSvg +
          foamSvg +
          '<ellipse cx="60" cy="' + g.liqY + '" rx="40" ry="3.2" fill="rgba(255,255,255,0.22)"/>' +
        '</g>' +
        garnishSvg +
        '<path d="' + g.outline + '" fill="none" stroke="var(--glass-stroke)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
        g.stem +
        rimSvg +
        '<path d="' + g.shine + '" fill="none" stroke="var(--glass-shine)" stroke-width="2.8" stroke-linecap="round"/>' +
      '</svg>'
    );
  }

  function renderCocktailVisual(recipe) {
    if (recipe && recipe.image_url && /^\.\/api\/uploads\/[a-zA-Z0-9_-]+\.webp$/.test(recipe.image_url)) {
      return (
        '<img src="' + escAttr(recipe.image_url) + '" alt="' + escAttr(recipe.name) + '" loading="lazy"/>'
      );
    }
    return renderCocktailSvg(recipe && recipe.visual, recipe && recipe.name);
  }

  global.BarOSVisuals = {
    renderCocktailSvg: renderCocktailSvg,
    renderCocktailVisual: renderCocktailVisual
  };
})(window);
