"use client";

import React, { useRef, useEffect } from "react";

interface MousePixelTrailProps {
    pixelSize?: number;
    effectRadius?: number;
    primaryColor?: string;
    secondaryColor?: string;
    glowIntensity?: number;
    fadeSpeed?: number;
    className?: string;
}

export function MousePixelTrail({
    pixelSize = 8,
    effectRadius = 150,
    primaryColor = "#22d3ee",
    secondaryColor = "#3b82f6",
    glowIntensity = 0.6,
    fadeSpeed = 0.92,
    className = "",
}: MousePixelTrailProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const mouseRef = useRef({ x: -9999, y: -9999 });
    const pixelsRef = useRef<Map<string, { x: number; y: number; opacity: number; color: string }>>(new Map());
    const animationRef = useRef<number>(0);

    const hexToRgb = (hex: string) => {
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16),
        } : { r: 34, g: 211, b: 238 };
    };

    useEffect(() => {
        let active = true;

        const draw = () => {
            if (!active) return;
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext("2d");

            if (!canvas || !ctx) {
                animationRef.current = requestAnimationFrame(draw);
                return;
            }

            const { width, height } = canvas;
            ctx.clearRect(0, 0, width, height);

            const mouse = mouseRef.current;
            const pixels = pixelsRef.current;

            if (mouse.x > 0 && mouse.y > 0) {
                const cols = Math.ceil(effectRadius * 2 / pixelSize);

                for (let i = 0; i < cols; i++) {
                    for (let j = 0; j < cols; j++) {
                        const px = mouse.x - effectRadius + i * pixelSize + pixelSize / 2;
                        const py = mouse.y - effectRadius + j * pixelSize + pixelSize / 2;

                        const dx = px - mouse.x;
                        const dy = py - mouse.y;
                        const distance = Math.sqrt(dx * dx + dy * dy);

                        if (distance < effectRadius) {
                            const gridX = Math.floor(px / pixelSize) * pixelSize;
                            const gridY = Math.floor(py / pixelSize) * pixelSize;
                            const key = `${gridX},${gridY}`;

                            const distanceFactor = 1 - (distance / effectRadius);
                            const opacity = distanceFactor * glowIntensity;
                            const useSecondary = Math.random() > 0.7;
                            const color = useSecondary ? secondaryColor : primaryColor;

                            const existing = pixels.get(key);
                            if (!existing || existing.opacity < opacity) {
                                pixels.set(key, { x: gridX, y: gridY, opacity, color });
                            }
                        }
                    }
                }
            }

            pixels.forEach((pixel, key) => {
                const rgb = hexToRgb(pixel.color);

                const glowSize = pixelSize * 2;
                const gradient = ctx.createRadialGradient(
                    pixel.x + pixelSize / 2, pixel.y + pixelSize / 2, 0,
                    pixel.x + pixelSize / 2, pixel.y + pixelSize / 2, glowSize
                );
                gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${pixel.opacity * 0.3})`);
                gradient.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);

                ctx.fillStyle = gradient;
                ctx.fillRect(pixel.x - pixelSize / 2, pixel.y - pixelSize / 2, pixelSize * 2, pixelSize * 2);

                ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${pixel.opacity})`;
                ctx.fillRect(pixel.x, pixel.y, pixelSize - 1, pixelSize - 1);

                pixel.opacity *= fadeSpeed;

                if (pixel.opacity < 0.01) {
                    pixels.delete(key);
                }
            });

            animationRef.current = requestAnimationFrame(draw);
        };

        animationRef.current = requestAnimationFrame(draw);
        return () => {
            active = false;
            cancelAnimationFrame(animationRef.current);
        };
    }, [pixelSize, effectRadius, primaryColor, secondaryColor, glowIntensity, fadeSpeed]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const handleResize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };

        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            mouseRef.current = { x: e.clientX, y: e.clientY };
        };
        window.addEventListener("mousemove", handleMouseMove);
        return () => window.removeEventListener("mousemove", handleMouseMove);
    }, []);

    return (
        <canvas
            ref={canvasRef}
            className={`pointer-events-none ${className}`}
        />
    );
}

export default MousePixelTrail;
