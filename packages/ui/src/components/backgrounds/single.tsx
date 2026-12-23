import { Component, type ReactNode, useEffect, useMemo, useRef } from 'react';

import { describeError } from '@busypeople/lib/error/describe';
import useLogger from '@busypeople/ui/hooks/logger/use';
import { cn } from '@busypeople/ui/lib/utils';

import { Canvas, invalidate, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { setConsoleFunction as setThreeJSConsole } from 'three';

/**
 * The animation is only a decoration: failing (no WebGL in the browser, a
 * lost GPU…), it goes, and the page stays.
 */
class DecorationBoundary extends Component<
    { children: ReactNode; onError: (err: unknown) => void },
    { failed: boolean }
> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(err: unknown) {
        this.props.onError(err);
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

interface IShaderPlaneProps {
    fragmentShader: string;
    uniforms: { [key: string]: { value: unknown } };
    vertexShader: string;
}

const ShaderPlane = ({
    fragmentShader,
    uniforms,
    vertexShader,
}: IShaderPlaneProps) => {
    const meshRef = useRef<THREE.Mesh>(null);
    const elapsed = useRef(0);
    const { size } = useThree();

    useFrame((state) => {
        elapsed.current = state.clock.elapsedTime;
        if (meshRef.current) {
            const material = meshRef.current.material as THREE.ShaderMaterial;
            material.uniforms.u_time.value = elapsed.current;
            material.uniforms.u_resolution.value.set(
                size.width,
                size.height,
                1.0,
            );
            material.uniformsNeedUpdate = true;
        }
        invalidate();
    });

    return (
        <mesh ref={meshRef}>
            <planeGeometry args={[2, 2]} />
            <shaderMaterial
                depthTest={false}
                depthWrite={false}
                fragmentShader={fragmentShader}
                side={THREE.FrontSide}
                uniforms={uniforms}
                vertexShader={vertexShader}
            />
        </mesh>
    );
};

interface IShaderBackgroundProps {
    className?: string;
    fragmentShader?: string;
    uniforms?: { [key: string]: { value: unknown } };
    vertexShader?: string;
}

const SingleBackground = ({
    className,
    fragmentShader = `
    precision highp float;
    varying vec2 vUv;
    uniform float u_time;
    uniform vec3 u_resolution;
    uniform float u_invert;

    float lightImpulses(vec2 v, float time) {
        float streak = 0.0;

        for (int j = 0; j < 4; j++) {
            float seed = float(j) * 1.37;
            float phase = dot(v, normalize(vec2(sin(seed*12.3), cos(seed*4.7))));
            float speed = 0.4 + fract(sin(seed*77.7)*43758.5);

            float pulse = exp(-30.0 * pow(fract(phase*0.2 + time*speed) - 0.5, 2.0));

            streak += pulse;
        }

        return streak;
    }

    vec4 getScene(vec2 fragCoord, vec2 resolution) {
        float i = .13, a;
        vec2 r = resolution;

        vec2 p = (fragCoord+fragCoord - r) / r.y / .9;
        vec2 d = vec2(-1,1);
        vec2 b = p - i*d;
        vec2 c = p * mat2(1, 1, d/(.1 + i/dot(b,b)));
        vec2 v = c * mat2(cos(.5*log(a=dot(c,c))))/i;
        vec2 w = vec2(0.0);

        for(; i++<9.; w += 1.1+sin(v))
            v += 0.9* sin(v.yx/i+u_time) / i + .3;

        i = length(5.0);

        vec4 base = 0.9 - exp( -exp( c.x * vec4(0.0,0.0,0,0) )
                       /  vec4(length(w))
                       / ( 2. + i*i/4. - i )
                       / ( .5 + 1. / a )
                       / ( .03 + abs( length(p)-.7 ) )
                 );

        float streak = lightImpulses(v, u_time);
        base.rgb += streak * 0.015;

        return base;
    }

    void mainImage(out vec4 fragColor, in vec2 fragCoord)
    {
        vec2 r = u_resolution.xy;
        vec2 uv = fragCoord / r;

        float u_aberration = 10.0;
        float ChromaticAberration = u_aberration;
        vec2 texel = 1.0 / r;
        vec2 coords = (uv - 0.5) * 2.0;
        float coordDot = dot(coords, coords);
        vec2 precompute = ChromaticAberration * coordDot * coords;

        vec2 uvR = uv - texel * precompute;
        vec2 uvB = uv + texel * precompute;

        vec2 fragCoordR = uvR * r;
        vec2 fragCoordB = uvB * r;

        vec4 colR = getScene(fragCoordR, r);
        vec4 colG = getScene(fragCoord , r);
        vec4 colB = getScene(fragCoordB, r);

        fragColor = vec4(colR.r, colG.g, colB.b, 1.0);
    }

    void main() {
        vec4 fragColor;
        vec2 fragCoord = vUv * u_resolution.xy;
        mainImage(fragColor, fragCoord);
        gl_FragColor = mix(fragColor, vec4(1.0 - fragColor.rgb, 1.0), u_invert);
    }
  `,
    uniforms = {},
    vertexShader = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position, 1.0);
    }
  `,
}: IShaderBackgroundProps) => {
    const { getLogger } = useLogger();
    const isDark = () => document.documentElement.classList.contains('dark');

    const invertUniform = useRef({ value: isDark() ? 0.0 : 1.0 });

    useEffect(() => {
        const logger = getLogger(
            '@busypeople/ui/components/backgrounds/single:ThreeJS',
        );

        // Only keep warn and error and R3F v9 internally creates a THREE.Clock which
        // is deprecated since three r183.
        // Suppress this specific warning until R3F v10 ships with THREE.Timer support.
        setThreeJSConsole(
            (type: string, message: string, ...params: unknown[]) => {
                if (!['error', 'warn'].includes(type)) return;
                if (type === 'warn' && message.includes('Clock')) return;

                if (type === 'warn') {
                    logger.warn(message, ...params);
                } else {
                    logger.error(message, ...params);
                }
            },
        );
    }, [getLogger]);

    useEffect(() => {
        const observer = new MutationObserver(() => {
            invertUniform.current.value = isDark() ? 0.0 : 1.0;
        });
        observer.observe(document.documentElement, {
            attributeFilter: ['class'],
            attributes: true,
        });
        return () => observer.disconnect();
    }, []);

    const shaderUniforms = useMemo(
        () => ({
            u_invert: invertUniform.current,
            u_resolution: { value: new THREE.Vector3(1, 1, 1) },
            u_time: { value: 0 },
            ...uniforms,
        }),
        [uniforms],
    );

    return (
        <section
            className={cn(
                'absolute',
                'bg-neutral-50',
                'dark:bg-neutral-950',
                'h-screen',
                'inset-0',
                'w-full',

                className,
            )}
        >
            <DecorationBoundary
                onError={(err) =>
                    getLogger(
                        '@busypeople/ui/components/backgrounds/single',
                    ).warn('background not animated', describeError(err))
                }
            >
                <Canvas frameloop="always">
                    <ShaderPlane
                        fragmentShader={fragmentShader}
                        uniforms={shaderUniforms}
                        vertexShader={vertexShader}
                    />
                </Canvas>
            </DecorationBoundary>
        </section>
    );
};

export default SingleBackground;
