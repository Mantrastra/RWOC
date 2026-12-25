import { cn } from "@/lib/utils";
import React, { useRef, useState, useEffect, useCallback } from 'react';

/**
 * MouseFollowerBackground - Large spotlight that follows the mouse (for Login page only)
 */
export const MouseFollowerBackground = ({ className = '' }) => {
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const handleMouseMove = (e) => {
            setPosition({ x: e.clientX, y: e.clientY });
            if (!isVisible) setIsVisible(true);
        };

        const handleMouseLeave = () => setIsVisible(false);
        const handleMouseEnter = () => setIsVisible(true);

        window.addEventListener('mousemove', handleMouseMove);
        document.body.addEventListener('mouseleave', handleMouseLeave);
        document.body.addEventListener('mouseenter', handleMouseEnter);

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            document.body.removeEventListener('mouseleave', handleMouseLeave);
            document.body.removeEventListener('mouseenter', handleMouseEnter);
        };
    }, [isVisible]);

    return (
        <div className={cn("fixed inset-0 pointer-events-none z-0 overflow-hidden", className)}>
            {/* Large gradient spotlight */}
            <div
                className="fixed pointer-events-none transition-opacity duration-700"
                style={{
                    left: position.x,
                    top: position.y,
                    width: '900px',
                    height: '900px',
                    transform: 'translate(-50%, -50%)',
                    background: 'radial-gradient(circle, rgba(var(--accent-rgb), 0.12) 0%, transparent 55%)',
                    opacity: isVisible ? 1 : 0,
                }}
            />
            {/* Inner concentrated glow */}
            <div
                className="fixed pointer-events-none transition-opacity duration-500"
                style={{
                    left: position.x,
                    top: position.y,
                    width: '400px',
                    height: '400px',
                    transform: 'translate(-50%, -50%)',
                    background: 'radial-gradient(circle, rgba(var(--accent-rgb), 0.15) 0%, transparent 50%)',
                    opacity: isVisible ? 1 : 0,
                }}
            />
        </div>
    );
};

/**
 * SpotlightCard - Card with spotlight effect that follows mouse
 */
export const SpotlightCard = React.forwardRef(({ className = '', children, ...props }, ref) => {
    const cardRef = useRef(null);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [isHovered, setIsHovered] = useState(false);

    const handleMouseMove = useCallback((e) => {
        if (!cardRef.current) return;
        const rect = cardRef.current.getBoundingClientRect();
        setPosition({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        });
    }, []);

    const handleMouseEnter = useCallback(() => setIsHovered(true), []);
    const handleMouseLeave = useCallback(() => setIsHovered(false), []);

    const setRefs = useCallback((node) => {
        cardRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
    }, [ref]);

    return (
        <div
            ref={setRefs}
            onMouseMove={handleMouseMove}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className={cn("card-spotlight", className)}
            {...props}
        >
            {/* Spotlight */}
            <div
                className="pointer-events-none absolute inset-0 transition-opacity duration-500 rounded-[24px]"
                style={{
                    opacity: isHovered ? 1 : 0,
                    background: `radial-gradient(600px circle at ${position.x}px ${position.y}px, rgba(var(--accent-rgb), 0.1), transparent 40%)`,
                }}
            />
            {/* Top border glow */}
            <div
                className="pointer-events-none absolute top-0 left-0 right-0 h-px transition-opacity duration-500 rounded-t-[24px]"
                style={{
                    opacity: isHovered ? 1 : 0,
                    background: `linear-gradient(90deg, transparent, rgba(var(--accent-rgb), 0.5) 50%, transparent)`,
                }}
            />
            {children}
        </div>
    );
});

SpotlightCard.displayName = 'SpotlightCard';

/**
 * PrimaryButton - Main action button with accent color
 */
export const PrimaryButton = ({ children, className = '', onClick, disabled = false, type = 'button' }) => {
    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled}
            className={cn("btn-primary", className)}
        >
            {children}
        </button>
    );
};

/**
 * OutlineButton - Secondary button with border
 */
export const OutlineButton = ({ children, className = '', onClick, disabled = false, type = 'button' }) => {
    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled}
            className={cn("btn-outline", disabled && "opacity-50 cursor-not-allowed", className)}
        >
            {children}
        </button>
    );
};

/**
 * PremiumInput - Input with focus effects
 */
export const PremiumInput = React.forwardRef(({ className = '', ...props }, ref) => {
    return (
        <input
            ref={ref}
            className={cn("input-premium", className)}
            {...props}
        />
    );
});

PremiumInput.displayName = 'PremiumInput';

/**
 * FloatingElement - Subtle floating animation
 */
export const FloatingElement = ({ children, delay = 0, className = '' }) => {
    return (
        <div
            className={cn("float-animation", className)}
            style={{ animationDelay: `${delay}s` }}
        >
            {children}
        </div>
    );
};

/**
 * IconBox - Container for icons with accent styling
 */
export const IconBox = ({ children, className = '', size = 'md' }) => {
    const sizeClass = size === 'lg' ? 'icon-box icon-box-lg' : 'icon-box';
    return (
        <div className={cn(sizeClass, className)}>
            {children}
        </div>
    );
};

/**
 * TextAccent - Accent colored text
 */
export const TextAccent = ({ children, className = '', bold = false }) => {
    return (
        <span className={cn(bold ? 'text-accent-bold' : 'text-accent', className)}>
            {children}
        </span>
    );
};

export default {
    MouseFollowerBackground,
    SpotlightCard,
    PrimaryButton,
    OutlineButton,
    PremiumInput,
    FloatingElement,
    IconBox,
    TextAccent,
};
