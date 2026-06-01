document.addEventListener("DOMContentLoaded", () => {
  // --- DOM要素の取得 ---
  const slotSection = document.getElementById("slot-section");
  const slotContainer = document.getElementById("slot-container");
  const btnLaunch = document.getElementById("btn-launch");
  
  const mapSection = document.getElementById("map-section");
  const globeSvgElement = document.getElementById("globe-svg");
  const dartFlightZone = document.getElementById("dart-flight-zone");
  const dart = document.getElementById("dart");
  
  const resultModal = document.getElementById("result-modal");
  const modalFlag = document.getElementById("modal-flag");
  const modalTitle = document.getElementById("modal-title");
  const modalSubtitle = document.getElementById("modal-subtitle");
  const modalPopulation = document.getElementById("modal-population");
  const modalFood = document.getElementById("modal-food");
  const modalSpot = document.getElementById("modal-spot");
  const modalTrivia = document.getElementById("modal-trivia");
  const btnRetry = document.getElementById("btn-retry");
  const btnMute = document.getElementById("btn-mute");
  const svgUnmuted = document.getElementById("svg-unmuted");
  const svgMuted = document.getElementById("svg-muted");

  // --- 状態変数 ---
  let isSpinning = false;
  let worldData = null; // 地図のTopoJSON
  let isMuted = false;
  
  // D3地球儀の設定
  const width = globeSvgElement.clientWidth || 600;
  const height = globeSvgElement.clientHeight || 600;
  const defaultScale = Math.min(width, height) / 2.3;
  
  const projection = d3.geoOrthographic()
    .scale(defaultScale)
    .translate([width / 2, height / 2])
    .clipAngle(90);
    
  const path = d3.geoPath().projection(projection);
  const svg = d3.select("#globe-svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

  // 地球儀描画グループ
  const oceanGroup = svg.append("g").attr("class", "ocean-group");
  const gridGroup = svg.append("g").attr("class", "grid-group");
  const landGroup = svg.append("g").attr("class", "land-group");

  // 海を描画
  oceanGroup.append("circle")
    .attr("cx", width / 2)
    .attr("cy", height / 2)
    .attr("r", defaultScale)
    .attr("class", "globe-water");

  // 緯度経度グリッドを描画
  const graticule = d3.geoGraticule();
  gridGroup.append("path")
    .datum(graticule)
    .attr("class", "globe-grid")
    .attr("d", path);

  // --- ミュートコントロール ---
  btnMute.addEventListener("click", () => {
    isMuted = window.sound.toggleMute();
    if (isMuted) {
      svgUnmuted.style.display = "none";
      svgMuted.style.display = "block";
    } else {
      svgUnmuted.style.display = "block";
      svgMuted.style.display = "none";
    }
  });

  // --- 地図データのロード ---
  d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json")
    .then(data => {
      worldData = data;
      const countries = topojson.feature(data, data.objects.countries).features;
      
      // 国を描画
      landGroup.selectAll("path")
        .data(countries)
        .enter()
        .append("path")
        .attr("class", "globe-land")
        .attr("d", path)
        .attr("id", d => `country-${d.properties.name.replace(/\s+/g, '-')}`);
        
      // 地球儀にインタラクティブなドラッグ操作を追加（突き刺さった後に動かせる）
      const drag = d3.drag()
        .on("drag", (event) => {
          // ドラッグ中の地球儀回転
          const rotate = projection.rotate();
          const k = 75 / projection.scale();
          projection.rotate([
            rotate[0] + event.dx * k,
            rotate[1] - event.dy * k
          ]);
          updateGlobePaths();
        });
        
      svg.call(drag);
    })
    .catch(error => {
      console.error("地図データの読み込みに失敗しました:", error);
    });

  function updateGlobePaths() {
    svg.selectAll("path.globe-land").attr("d", path);
    svg.selectAll("path.globe-grid").attr("d", path);
    // 海の円の半径もスケールに合わせて更新
    oceanGroup.select("circle").attr("r", projection.scale());
  }

  // --- スロットドラムの構築 ---
  const itemHeight = 140; // style.cssの.slot-itemの高さと一致させる
  let slotItemsData = [];
  
  function initSlot() {
    slotContainer.innerHTML = "";
    
    // スロットの回転をリアルにするため、各国のデータを3回繰り返して長いドラムを作成する
    // 1週目：導入、2週目：高速回転用、3週目：最終決定用
    const repeats = 4;
    slotItemsData = [];
    
    for (let r = 0; r < repeats; r++) {
      // 毎回シャッフルして並べることでランダム感を出す
      const shuffled = [...COUNTRIES].sort(() => Math.random() - 0.5);
      slotItemsData = slotItemsData.concat(shuffled);
    }
    
    // DOM要素の生成
    slotItemsData.forEach(country => {
      const item = document.createElement("div");
      item.className = "slot-item";
      item.innerHTML = `
        <span class="flag">${country.flag}</span>
        <span class="name">${country.name}</span>
      `;
      slotContainer.appendChild(item);
    });
    
    // 初期位置 (0番目の中央揃え)
    slotContainer.style.transform = `translateY(0px)`;
  }
  
  initSlot();

  // --- スロット回転音の物理シミュレーション ---
  // CSSの transition: transform に合わせて、スクロール位置を監視し、
  // アイテムが切り替わるタイミングでクリック音を鳴らす
  function startSlotSoundSync(duration, targetY) {
    const startTime = performance.now();
    let lastPlayedIndex = 0;
    
    // transitionのイージング (cubic-bezier(0.15, 0.85, 0.3, 1)) を近似計算するヘルパー
    // 減速を滑らかにシミュレートするため
    function easeOutCubic(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    function checkSound() {
      if (!isSpinning) return;
      
      const now = performance.now();
      const elapsed = (now - startTime) / duration;
      
      if (elapsed >= 1) return; // 終了
      
      // 現在のイージングされた進捗度
      const progress = easeOutCubic(elapsed);
      const currentY = progress * targetY;
      
      // 通過したスロットアイテムのインデックス
      const currentIndex = Math.floor(Math.abs(currentY) / itemHeight);
      
      if (currentIndex > lastPlayedIndex) {
        window.sound.playClick();
        lastPlayedIndex = currentIndex;
      }
      
      requestAnimationFrame(checkSound);
    }
    
    requestAnimationFrame(checkSound);
  }

  // --- ダーツを投げる！ メインシーケンス ---
  btnLaunch.addEventListener("click", () => {
    if (isSpinning || !worldData) return;
    
    isSpinning = true;
    btnLaunch.disabled = true;
    window.sound.resume(); // オーディオ再開
    
    // モーダルや前の状態をリセット
    resultModal.classList.remove("active");
    mapSection.classList.remove("show-result");
    d3.selectAll(".globe-land").classed("globe-country-active", false);
    
    // 当選国を決定 (COUNTRIESデータベースからランダムに1つ)
    const targetCountry = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
    
    // スロットの最終周(4周目)で当選国が止まるようにY座標を計算する
    const repeatCount = 3; // 4周目（インデックスとしては3周目）
    const targetBaseIndex = repeatCount * COUNTRIES.length;
    
    // 4周目の配列の中から当選国を探す
    let targetLocalIndex = 0;
    for (let i = targetBaseIndex; i < slotItemsData.length; i++) {
      if (slotItemsData[i].code === targetCountry.code) {
        targetLocalIndex = i;
        break;
      }
    }
    
    // ドラムの高さ分移動させ、かつ中央に綺麗に収まるようにY座標をセット
    // 1枚目のアイテムが中央に来る状態が translateY(0)
    const targetY = -targetLocalIndex * itemHeight;
    const spinDuration = 4000; // 回転時間（ミリ秒）
    
    // CSS transitionを設定して回転開始
    slotContainer.style.transition = `transform ${spinDuration}ms cubic-bezier(0.15, 0.85, 0.3, 1)`;
    slotContainer.style.transform = `translateY(${targetY}px)`;
    
    // 効果音の同期開始
    startSlotSoundSync(spinDuration, targetY);
    
    // スロット停止後のアクション
    setTimeout(() => {
      // 決定ファンファーレ
      window.sound.playConfirm();
      
      // スロット結果を一時フラッシュ
      const activeSlotItem = slotContainer.children[targetLocalIndex];
      activeSlotItem.style.textShadow = "0 0 20px #00f2fe, 0 0 30px #ff007f";
      activeSlotItem.style.color = "#00f2fe";
      
      setTimeout(() => {
        // スロット画面をフェードアウトし、地球儀画面へ移行
        slotSection.classList.add("fade-out");
        
        setTimeout(() => {
          slotSection.style.display = "none";
          mapSection.classList.add("active");
          
          // 地球儀アニメーションの実行
          startGlobeSequence(targetCountry);
        }, 800);
      }, 1000);
      
    }, spinDuration);
  });

  // --- 地球儀回転 ＆ ダーツ投射演出 ---
  function startGlobeSequence(targetCountry) {
    const coords = targetCountry.coords; // [経度, 緯度]
    const r0 = projection.rotate();
    
    // 決定した国が画面のど真ん中（正面）に来るように回転角度を計算
    // projection.rotate([-longitude, -latitude]) で正面になる
    const r1 = [-coords[0], -coords[1]];
    
    // 演出をダイナミックにするため、逆方向に1回転(360度)余分に回す
    const r1Interpolated = [r1[0] - 360, r1[1]];
    const s0 = projection.scale();
    const s1 = defaultScale * 1.5; // ターゲットに1.5倍ズームイン
    
    const rotateDuration = 2200;
    
    // D3のトランジションで地球儀を回転・ズーム
    d3.transition()
      .duration(rotateDuration)
      .ease(d3.easeCubicOut)
      .tween("rotate_zoom", () => {
        const rotateInterpolator = d3.interpolate(r0, r1Interpolated);
        const scaleInterpolator = d3.interpolate(s0, s1);
        
        return (t) => {
          projection.rotate(rotateInterpolator(t));
          projection.scale(scaleInterpolator(t));
          updateGlobePaths();
        };
      })
      .end()
      .then(() => {
        // 回転終了後、ダーツの投射シーケンスを開始
        launchDart(targetCountry);
      });
  }

  // --- ダーツ飛行＆突き刺さりアニメーション ---
  function launchDart(targetCountry) {
    // 地球儀がズーム・回転し終えた状態での、対象国のスクリーン座標を計算
    // 回転によって対象国は画面のド真ん中に位置しているため、
    // 基本的には SVG の中心点 [width / 2, height / 2] になるが、
    // projection を使って正確に座標を取得する
    const screenCoords = projection(targetCountry.coords);
    const targetX = screenCoords[0];
    const targetY = screenCoords[1];
    
    // ダーツのCSSカスタムプロパティをセット
    dart.style.setProperty("--target-x", `${targetX - 40}px`); // ダーツのサイズが80pxなので、中心を合わせるために -40px
    dart.style.setProperty("--target-y", `${targetY - 80}px`); // 針先(bottom center)をターゲット座標に一致させるため -80px
    
    // ダーツ飛行開始 (CSSのFlyingアニメーション起動)
    dart.classList.remove("wobbling");
    dart.classList.add("flying");
    
    // 風切り音
    window.sound.playThrow();
    
    // 飛行終了（0.7秒後、CSSアニメーションのdurationと一致させる）
    setTimeout(() => {
      // 飛行クラスを解除し、突き刺さり振動クラスを付与
      dart.classList.remove("flying");
      dart.classList.add("wobbling");
      
      // 突き刺さり「ドスッ」音
      window.sound.playHit();
      
      // 波紋（リップル）エフェクトの生成
      createRipple(targetX, targetY);
      
      // 火花パーティクルエフェクトの生成
      createParticles(targetX, targetY);
      
      // ダーツ振動が少し落ち着いた頃（0.5秒後）、国をハイライトしてモーダルを表示
      setTimeout(() => {
        // D3で対象国のSVG要素をハイライト
        const countryElementId = `country-${targetCountry.englishName.replace(/\s+/g, '-')}`;
        d3.select(`#${countryElementId}`).classed("globe-country-active", true);
        
        // モーダルの内容を更新して表示
        showResultModal(targetCountry);
      }, 500);
      
    }, 700);
  }

  // --- 波紋エフェクト ---
  function createRipple(x, y) {
    const ripple = document.createElement("div");
    ripple.className = "ripple";
    ripple.style.setProperty("--ripple-x", `${x}px`);
    ripple.style.setProperty("--ripple-y", `${y}px`);
    dartFlightZone.appendChild(ripple);
    
    // アニメーション完了後にDOMから削除
    setTimeout(() => {
      ripple.remove();
    }, 1000);
  }

  // --- 火花パーティクルエフェクト ---
  function createParticles(x, y) {
    const particleCount = 25;
    const colors = ["#00f2fe", "#ff007f", "#ffffff", "#4facfe"];
    
    for (let i = 0; i < particleCount; i++) {
      const particle = document.createElement("div");
      particle.className = "particle";
      
      // ランダムな飛び散り方向と距離 (ベクトル)
      const angle = Math.random() * Math.PI * 2;
      const velocity = 50 + Math.random() * 100;
      const vx = Math.cos(angle) * velocity;
      const vy = Math.sin(angle) * velocity;
      
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      
      particle.style.background = randomColor;
      particle.style.boxShadow = `0 0 8px ${randomColor}`;
      particle.style.setProperty("--start-x", `${x}px`);
      particle.style.setProperty("--start-y", `${y}px`);
      particle.style.setProperty("--vx", `${vx}px`);
      particle.style.setProperty("--vy", `${vy}px`);
      
      dartFlightZone.appendChild(particle);
      
      // 完了後に削除
      setTimeout(() => {
        particle.remove();
      }, 800);
    }
  }

  // --- 結果モーダルの表示 ---
  function showResultModal(country) {
    modalFlag.textContent = country.flag;
    modalTitle.textContent = country.name;
    modalSubtitle.textContent = `${country.englishName} (首都: ${country.capital})`;
    modalPopulation.textContent = country.population;
    modalFood.textContent = country.food;
    modalSpot.textContent = country.spot;
    modalTrivia.textContent = country.trivia;
    
    // 映画リストの描画
    const movieContainer = document.getElementById("modal-movies");
    movieContainer.innerHTML = "";
    if (country.movies && country.movies.length > 0) {
      const listWrapper = document.createElement("div");
      listWrapper.className = "movie-list";
      country.movies.forEach(movie => {
        const tag = document.createElement("span");
        tag.className = "movie-tag";
        tag.textContent = movie;
        listWrapper.appendChild(tag);
      });
      movieContainer.appendChild(listWrapper);
    } else {
      movieContainer.textContent = "なし";
    }
    
    // 左右並びのレイアウトに切り替え
    mapSection.classList.add("show-result");
    resultModal.classList.add("active");
  }

  // --- もう一度投げる！（リセット） ---
  btnRetry.addEventListener("click", () => {
    // ボタンの非活性解除
    btnLaunch.disabled = false;
    isSpinning = false;
    
    // モーダルとダーツを非表示に
    resultModal.classList.remove("active");
    mapSection.classList.remove("show-result");
    dart.classList.remove("wobbling", "flying");
    
    // ハイライトをリセット
    d3.selectAll(".globe-land").classed("globe-country-active", false);
    
    // 地球儀を元のスケール・回転に戻す
    const r0 = projection.rotate();
    const s0 = projection.scale();
    
    d3.transition()
      .duration(1200)
      .ease(d3.easeCubicInOut)
      .tween("reset_globe", () => {
        const rotateInterpolator = d3.interpolate(r0, [0, 0]);
        const scaleInterpolator = d3.interpolate(s0, defaultScale);
        return (t) => {
          projection.rotate(rotateInterpolator(t));
          projection.scale(scaleInterpolator(t));
          updateGlobePaths();
        };
      });
      
    // 地球儀を非アクティブにし、スロットを初期化して再表示
    setTimeout(() => {
      mapSection.classList.remove("active");
      slotSection.style.display = "flex";
      
      // 次の回転のためにスロットをシャッフル初期化
      initSlot();
      
      setTimeout(() => {
        slotSection.classList.remove("fade-out");
      }, 50);
    }, 1000);
  });
});
