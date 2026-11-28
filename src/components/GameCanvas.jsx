import React, { useEffect, useRef } from 'react';
import { TARGET_RADIUS, COLORS, SPAWN_RATE } from '../constants';

const MAX_TARGETS = 32;
const MAX_PLAYER_BULLETS = 24;
const MAX_ENEMY_BULLETS = 72;
const MAX_PARTICLES = 120;
const getShipY = () => window.innerHeight - Math.max(110, Math.min(150, window.innerHeight * 0.16));

const GameCanvas = ({ 
  onScoreUpdate, 
  onEnemyDefeated,
  onDamage,
  isActive, 
  isSlowMo,
  isDoublePoints,
  isShield,
  isMega,
  isBot,
  inputControlsRef,
  currentPhase,
  gameMode,
  phaseKills,
  selectedShip
}) => {
  const canvasRef = useRef(null);
  const targetsRef = useRef([]);
  const bulletsRef = useRef([]);
  const enemyBulletsRef = useRef([]);
  const particlesRef = useRef([]);
  const shipRef = useRef({ x: window.innerWidth / 2, y: getShipY() });
  const shipImageRef = useRef(null);
  const phaseBgImageRef = useRef(null);
  const requestRef = useRef(null);
  const lastSpawnRef = useRef(0);
  const lastFireRef = useRef(0);
  const lastBotClickRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const damageCooldownUntilRef = useRef(0);
  const contextRef = useRef(null);
  const backgroundLayerRef = useRef(null);
  const gridLayerRef = useRef({ canvas: null, width: 0, height: 0, slowMo: null });

  const rebuildBackgroundLayer = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const layer = document.createElement('canvas');
    layer.width = canvas.width;
    layer.height = canvas.height;
    const layerContext = layer.getContext('2d');
    if (!layerContext) return;

    if (phaseBgImageRef.current?.complete) {
      layerContext.drawImage(phaseBgImageRef.current, 0, 0, layer.width, layer.height);
      layerContext.fillStyle = 'rgba(15, 23, 42, 0.4)';
      layerContext.fillRect(0, 0, layer.width, layer.height);
    } else {
      layerContext.fillStyle = COLORS.background;
      layerContext.fillRect(0, 0, layer.width, layer.height);
    }
    backgroundLayerRef.current = layer;
  };

  const getGridLayer = (width, height, slowMo) => {
    const cached = gridLayerRef.current;
    if (cached.canvas && cached.width === width && cached.height === height && cached.slowMo === slowMo) {
      return cached.canvas;
    }

    const layer = document.createElement('canvas');
    layer.width = width;
    layer.height = height;
    const layerContext = layer.getContext('2d');
    if (!layerContext) return null;
    layerContext.strokeStyle = slowMo ? 'rgba(56, 189, 248, 0.1)' : 'rgba(255, 255, 255, 0.05)';
    layerContext.lineWidth = 1;
    for (let x = 0; x < width; x += 50) {
      layerContext.beginPath();
      layerContext.moveTo(x, 0);
      layerContext.lineTo(x, height);
      layerContext.stroke();
    }
    for (let y = 0; y < height; y += 50) {
      layerContext.beginPath();
      layerContext.moveTo(0, y);
      layerContext.lineTo(width, y);
      layerContext.stroke();
    }
    gridLayerRef.current = { canvas: layer, width, height, slowMo };
    return layer;
  };

  const gameStateRef = useRef({ isActive, isSlowMo, isDoublePoints, isShield, isMega, isBot, currentPhase, gameMode, phaseKills, onScoreUpdate, onEnemyDefeated, onDamage });

  useEffect(() => {
    gameStateRef.current = { isActive, isSlowMo, isDoublePoints, isShield, isMega, isBot, currentPhase, gameMode, phaseKills, onScoreUpdate, onEnemyDefeated, onDamage };
  }, [isActive, isSlowMo, isDoublePoints, isShield, isMega, isBot, currentPhase, gameMode, phaseKills, onScoreUpdate, onEnemyDefeated, onDamage]);

  const spawnTarget = () => {
    if (targetsRef.current.length >= MAX_TARGETS) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const side = Math.floor(Math.random() * 3); // Apenas 3 lados: Cima, Direita, Esquerda
    let x, y, vx, vy;
    const effectiveDifficulty = gameStateRef.current.gameMode === 'infinite'
      ? 1 + Math.floor(gameStateRef.current.phaseKills / 10)
      : gameStateRef.current.currentPhase;
    const speed = 2 + effectiveDifficulty * 1.2;
    const currentRadius = gameStateRef.current.isMega ? TARGET_RADIUS * 2 : TARGET_RADIUS;

    if (side === 0) { // Top
      x = Math.random() * width;
      y = -currentRadius;
      vx = (Math.random() - 0.5) * speed;
      vy = Math.random() * speed + 1;
    } else if (side === 1) { // Right
      x = width + currentRadius;
      y = Math.random() * (height * 0.7); // Limita o surgimento lateral até 70% da altura para não vir de trás
      vx = -(Math.random() * speed + 1);
      vy = (Math.random() - 0.5) * speed;
    } else { // Left
      x = -currentRadius;
      y = Math.random() * (height * 0.7); // Limita o surgimento lateral até 70% da altura para não vir de trás
      vx = Math.random() * speed + 1;
      vy = (Math.random() - 0.5) * speed;
    }

    const typeRand = Math.random();
    let type = 'normal';
    let color = COLORS.target;
    let points = 10;

    if (typeRand > 0.9) {
      type = 'bonus';
      color = COLORS.bonus;
      points = 50;
    } else if (typeRand > 0.8) {
      type = 'penalty';
      color = COLORS.penalty;
      points = 5;
    }

    const randomId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const newTarget = {
      id: randomId,
      x, y, vx, vy, radius: currentRadius, points, type, color,
      maxHealth: type === 'bonus' ? 3 : 1,
      health: type === 'bonus' ? 3 : 1,
    };

    targetsRef.current.push(newTarget);
  };

  const createExplosion = (x, y, color) => {
    const particleCount = Math.min(6, MAX_PARTICLES - particlesRef.current.length);
    for (let i = 0; i < particleCount; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 10,
        life: 1,
        color
      });
    }
  };

  const fireEnemyRetaliation = (target) => {
    const angleToShip = Math.atan2(shipRef.current.y - target.y, shipRef.current.x - target.x);
    const spread = Math.PI / 8;
    for (let shot = -1; shot <= 1; shot++) {
      const angle = angleToShip + shot * spread;
      enemyBulletsRef.current.push({
        x: target.x,
        y: target.y,
        vx: Math.cos(angle) * 5,
        vy: Math.sin(angle) * 5,
      });
      if (enemyBulletsRef.current.length > MAX_ENEMY_BULLETS) enemyBulletsRef.current.splice(0, 3);
    }
  };

  const update = (time) => {
    const gameState = gameStateRef.current;
    if (!gameState.isActive) return;

    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!ctx || !canvas) return;
    const frameScale = lastFrameTimeRef.current
      ? Math.min((time - lastFrameTimeRef.current) / (1000 / 60), 2)
      : 1;
    lastFrameTimeRef.current = time;
    const width = window.innerWidth;
    const height = window.innerHeight;

    // Spawn logic
    // Na carreira a dificuldade acompanha a fase; no infinito, sobe a cada 10 eliminações.
    const effectiveDifficulty = gameState.gameMode === 'infinite'
      ? 1 + Math.floor(gameState.phaseKills / 10)
      : gameState.currentPhase;
    if (time - lastSpawnRef.current > Math.max(150, SPAWN_RATE - effectiveDifficulty * 150)) {
      spawnTarget();
      lastSpawnRef.current = time;
    }

    // Bot logic
    if (gameState.isBot && time - lastBotClickRef.current > 300) {
      if (targetsRef.current.length > 0) {
        const target = targetsRef.current[0];
        if (target.type !== 'penalty') {
          target.health -= 1;
          createExplosion(target.x, target.y, target.color);
          if (target.health <= 0) {
            const finalPoints = gameState.isDoublePoints ? target.points * 2 : target.points;
            gameState.onScoreUpdate(finalPoints);
            gameState.onEnemyDefeated();
            if (target.type === 'normal') fireEnemyRetaliation(target);
            targetsRef.current.shift();
          }
          lastBotClickRef.current = time;
        }
      }
    }

    // Ship movement
    const horizontalDirection = Number(inputControlsRef.current.right) - Number(inputControlsRef.current.left);
    if (horizontalDirection !== 0) {
      shipRef.current.x = Math.min(
        width - 30,
        Math.max(30, shipRef.current.x + horizontalDirection * 12 * frameScale),
      );
    }

    // Firing logic
    if (inputControlsRef.current.fire && time - lastFireRef.current > 200) {
      if (bulletsRef.current.length < MAX_PLAYER_BULLETS) {
        bulletsRef.current.push({
          x: shipRef.current.x,
          y: shipRef.current.y - 20,
          vy: -10
        });
      }
      lastFireRef.current = time;
    }

    // Camadas estáticas são desenhadas uma vez e reutilizadas a cada frame.
    if (!backgroundLayerRef.current || backgroundLayerRef.current.width !== canvas.width || backgroundLayerRef.current.height !== canvas.height) {
      rebuildBackgroundLayer();
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (backgroundLayerRef.current) {
      ctx.drawImage(backgroundLayerRef.current, 0, 0);
    }

    // Slow mo effect overlay
    if (gameState.isSlowMo) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.1)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    
    // Shield effect overlay
    if (gameState.isShield) {
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.3)';
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, canvas.width, canvas.height);
    }

    const gridLayer = getGridLayer(canvas.width, canvas.height, gameState.isSlowMo);
    if (gridLayer) ctx.drawImage(gridLayer, 0, 0);

    // Update enemy bullets
    const speedMult = gameState.isSlowMo ? 0.3 : 1;
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fca5a5';
    const enemyBullets = enemyBulletsRef.current;
    enemyBullets.forEach(bullet => {
      bullet.x += bullet.vx * speedMult * frameScale;
      bullet.y += bullet.vy * speedMult * frameScale;
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, 5, 0, Math.PI * 2);
      ctx.fill();

      const distanceToShipSquared = (bullet.x - shipRef.current.x) ** 2 + (bullet.y - shipRef.current.y) ** 2;
      if (distanceToShipSquared < (50 + 6) ** 2) {
        if (!gameState.isShield && time >= damageCooldownUntilRef.current) {
          gameState.onDamage();
          damageCooldownUntilRef.current = time + 1000;
        }
        createExplosion(bullet.x, bullet.y, '#ef4444');
        bullet.toRemove = true;
      }
    });
    let enemyBulletWriteIndex = 0;
    for (let i = 0; i < enemyBullets.length; i++) {
      const bullet = enemyBullets[i];
      if (!bullet.toRemove && bullet.x > -30 && bullet.x < width + 30 && bullet.y > -30 && bullet.y < height + 30) {
        enemyBullets[enemyBulletWriteIndex++] = bullet;
      }
    }
    enemyBullets.length = enemyBulletWriteIndex;

    // Update player bullets
    const playerBullets = bulletsRef.current;
    const targets = targetsRef.current;
    playerBullets.forEach(bullet => {
      bullet.y += bullet.vy * frameScale;
      ctx.fillStyle = '#fff';
      ctx.fillRect(bullet.x - 2, bullet.y - 10, 4, 20);
      
      // Check collision with targets (cada bala pode acertar apenas um alvo)
      for (let targetIndex = 0; targetIndex < targets.length; targetIndex++) {
        const target = targets[targetIndex];
        if (target.toRemove) continue;
        const hitRadius = target.radius + 10;
        const distSquared = (bullet.x - target.x) ** 2 + (bullet.y - target.y) ** 2;
        if (distSquared < hitRadius ** 2) {
          target.health -= 1;
          createExplosion(target.x, target.y, target.color);
          bullet.toRemove = true;

          if (target.health <= 0) {
            const finalPoints = gameState.isDoublePoints ? target.points * 2 : target.points;
            gameState.onScoreUpdate(finalPoints);
            gameState.onEnemyDefeated();
            if (target.type === 'normal') fireEnemyRetaliation(target);
            target.toRemove = true;
          }
          break;
        }
      }
    });
    let targetWriteIndex = 0;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (!target.toRemove) targets[targetWriteIndex++] = target;
    }
    targets.length = targetWriteIndex;

    let playerBulletWriteIndex = 0;
    for (let i = 0; i < playerBullets.length; i++) {
      const bullet = playerBullets[i];
      if (!bullet.toRemove && bullet.y > -50) playerBullets[playerBulletWriteIndex++] = bullet;
    }
    playerBullets.length = playerBulletWriteIndex;

    // Update targets
    targetsRef.current.forEach(target => {
      target.x += target.vx * speedMult * frameScale;
      target.y += target.vy * speedMult * frameScale;

      // Check collision with ship
      const shipCollisionRadius = 50;
      const collisionRadius = target.radius + shipCollisionRadius;
      const distToShipSquared = (target.x - shipRef.current.x) ** 2 + (target.y - shipRef.current.y) ** 2;
      if (distToShipSquared < collisionRadius ** 2) {
        const canTakeDamage = time >= damageCooldownUntilRef.current;
        if (!gameState.isShield && canTakeDamage) {
          gameState.onDamage();
          damageCooldownUntilRef.current = time + 1000;
        }
        createExplosion(target.x, target.y, target.color);
        target.toRemove = true;
      }

      // Draw target
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.radius, 0, Math.PI * 2);
      ctx.fillStyle = target.color;
      ctx.fill();

      // Rings
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Barra de vida exclusiva dos inimigos verdes (bonus)
      if (target.type === 'bonus') {
        const barWidth = target.radius * 2;
        const barHeight = 5;
        const barX = target.x - barWidth / 2;
        const barY = target.y + target.radius + 8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(barX, barY, barWidth, barHeight);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(barX, barY, barWidth * (target.health / target.maxHealth), barHeight);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barWidth, barHeight);
      }
    });

    // Draw Ship
    const shipSize = 100; // Tamanho ideal para a pixel art
    if (shipImageRef.current) {
      ctx.drawImage(
        shipImageRef.current, 
        shipRef.current.x - shipSize / 2, 
        shipRef.current.y - shipSize / 2, 
        shipSize, 
        shipSize
      );
    } else {
      // Se a imagem ainda estiver carregando, desenhamos um brilho temporário
      // mas NUNCA mais o triângulo roxo.
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#a855f7';
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(shipRef.current.x, shipRef.current.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Remove off-screen or hit targets
    let targetInBoundsWriteIndex = 0;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (!target.toRemove && target.x > -100 && target.x < width + 100 && target.y > -100 && target.y < height + 100) {
        targets[targetInBoundsWriteIndex++] = target;
      }
    }
    targets.length = targetInBoundsWriteIndex;

    // Update particles
    particlesRef.current.forEach(p => {
      p.x += p.vx * frameScale;
      p.y += p.vy * frameScale;
      p.life -= 0.02 * frameScale;

      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 4, 4);
    });
    ctx.globalAlpha = 1;
    let particleWriteIndex = 0;
    for (let i = 0; i < particlesRef.current.length; i++) {
      const particle = particlesRef.current[i];
      if (particle.life > 0) particlesRef.current[particleWriteIndex++] = particle;
    }
    particlesRef.current.length = particleWriteIndex;

    requestRef.current = requestAnimationFrame(update);
  };

  useEffect(() => {
    const version = new Date().getTime();

    // Carregar Nave
    const shipImg = new Image();
    const shipFile = selectedShip === 'green' ? 'ship-green.png' : 'ship-transparent.webp';
    shipImg.src = `${shipFile}?v=${version}`;
    shipImg.onload = () => {
      shipImageRef.current = shipImg;
    };
    shipImg.onerror = () => {
      shipImg.src = `/-Void-Trigger/${shipFile}?v=${version}`;
    };

    // Carregar Fundo: cada modo/fase mantém seu próprio cenário.
    if (gameMode === 'infinite' || currentPhase === 1 || currentPhase === 2 || currentPhase === 3) {
      const bgImg = new Image();
      const backgroundFile = gameMode === 'infinite'
        ? 'infinite-bg.jpg'
        : currentPhase === 2
          ? 'level2-bg.jpg'
          : currentPhase === 3
            ? 'level3-bg.jpg'
            : 'level1-bg.png';
      bgImg.src = `${backgroundFile}?v=${version}`;
      bgImg.onload = () => {
        phaseBgImageRef.current = bgImg;
        backgroundLayerRef.current = null;
      };
      bgImg.onerror = () => {
        bgImg.src = `/-Void-Trigger/${backgroundFile}?v=${version}`;
      };
    } else {
      phaseBgImageRef.current = null;
      backgroundLayerRef.current = null;
    }
  }, [currentPhase, gameMode, selectedShip]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const resizeCanvas = () => {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      contextRef.current = canvas.getContext('2d', { alpha: false });
      if (contextRef.current) contextRef.current.imageSmoothingEnabled = false;
      backgroundLayerRef.current = null;
      gridLayerRef.current = { canvas: null, width: 0, height: 0, slowMo: null };
      shipRef.current.x = Math.min(Math.max(shipRef.current.x, 30), window.innerWidth - 30);
      shipRef.current.y = getShipY();
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    if (isActive) {
      requestRef.current = requestAnimationFrame(update);
    } else {
      lastFrameTimeRef.current = 0;
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isActive, currentPhase]);

  return (
    <canvas
      ref={canvasRef}
      width={window.innerWidth}
      height={window.innerHeight}
      aria-label="Área de jogo Void Trigger"
      className="block h-full w-full cursor-crosshair bg-slate-900"
      id="game-canvas"
      style={{ touchAction: 'none' }}
    />
  );
};

export default React.memo(GameCanvas);
