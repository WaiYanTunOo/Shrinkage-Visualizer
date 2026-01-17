import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, Info } from 'lucide-react';

const CovarianceApp = () => {
  const [nSamples] = useState(20);
  const [nFeatures] = useState(50);
  const [data, setData] = useState(null);
  const [sampleCov, setSampleCov] = useState(null);
  const [shrinkageAlpha, setShrinkageAlpha] = useState(0.5); // Default approx for Ledoit-Wolf visualization
  
  const canvasRefRaw = useRef(null);
  const canvasRefShrunk = useRef(null);

  // 1. Generate Data and Compute Sample Covariance
  const generateData = () => {
    // Generate random Gaussian data: 20 samples x 50 features
    const newData = [];
    for (let i = 0; i < nSamples; i++) {
      const row = [];
      for (let j = 0; j < nFeatures; j++) {
        // Box-Muller transform for standard normal distribution
        const u = 1 - Math.random(); 
        const v = Math.random();
        const z = Math.sqrt( -2.0 * Math.log( u ) ) * Math.cos( 2.0 * Math.PI * v );
        row.push(z);
      }
      newData.push(row);
    }
    setData(newData);

    // Compute Sample Covariance: (X^T * X) / n
    // Result is 50x50 matrix
    const cov = Array(nFeatures).fill(0).map(() => Array(nFeatures).fill(0));
    
    for (let i = 0; i < nFeatures; i++) {
      for (let j = 0; j < nFeatures; j++) {
        let sum = 0;
        for (let k = 0; k < nSamples; k++) {
          sum += newData[k][i] * newData[k][j];
        }
        cov[i][j] = sum / nSamples;
      }
    }
    setSampleCov(cov);
  };

  // Initial load
  useEffect(() => {
    generateData();
  }, []);

  // 2. Draw Heatmaps
  useEffect(() => {
    if (!sampleCov) return;

    drawHeatmap(canvasRefRaw.current, sampleCov, 0);
    drawHeatmap(canvasRefShrunk.current, sampleCov, shrinkageAlpha);
  }, [sampleCov, shrinkageAlpha]);

  // Helper: Get Color from value
  // Maps value to Blue (pos), White (0), Red (neg)
  const getColor = (value) => {
    const maxVal = 2.5; // Clamp for visualization contrast
    const normalized = Math.max(-1, Math.min(1, value / maxVal));
    
    // RdBu_r scale simulation
    // -1 (Red) -> 0 (White) -> 1 (Blue)
    let r, g, b;
    
    if (normalized < 0) {
      // Negative: White to Red
      // -1 => (178, 24, 43) (Dark Red)
      // 0 => (255, 255, 255)
      const t = Math.abs(normalized);
      r = Math.round(255 + (178 - 255) * t);
      g = Math.round(255 + (24 - 255) * t);
      b = Math.round(255 + (43 - 255) * t);
    } else {
      // Positive: White to Blue
      // 0 => (255, 255, 255)
      // 1 => (33, 102, 172) (Dark Blue)
      const t = normalized;
      r = Math.round(255 + (33 - 255) * t);
      g = Math.round(255 + (102 - 255) * t);
      b = Math.round(255 + (172 - 255) * t);
    }
    return `rgb(${r},${g},${b})`;
  };

  const drawHeatmap = (canvas, matrix, alpha) => {
    if (!canvas || !matrix) return;
    const ctx = canvas.getContext('2d');
    const size = 300; // Canvas size in pixels
    const cellSize = size / nFeatures;
    
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);

    // Calculate Shrunk Matrix on the fly for visualization
    // Target: Identity matrix scaled by average variance
    // Shrunk = (1-alpha)*S + alpha*Target
    
    let sumVar = 0;
    for(let i=0; i<nFeatures; i++) sumVar += matrix[i][i];
    const avgVar = sumVar / nFeatures;

    for (let i = 0; i < nFeatures; i++) {
      for (let j = 0; j < nFeatures; j++) {
        const rawVal = matrix[i][j];
        
        let val;
        if (alpha === 0) {
          val = rawVal;
        } else {
          // Apply Shrinkage
          const target = (i === j) ? avgVar : 0;
          val = (1 - alpha) * rawVal + alpha * target;
        }

        ctx.fillStyle = getColor(val);
        ctx.fillRect(j * cellSize, i * cellSize, cellSize, cellSize);
      }
    }
  };

  return (
    <div className="flex flex-col items-center justify-center p-6 bg-slate-50 min-h-screen font-sans">
      <div className="max-w-4xl w-full bg-white rounded-xl shadow-xl overflow-hidden">
        
        {/* Header */}
        <div className="bg-slate-800 p-6 text-white flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">Ledoit-Wolf Shrinkage Visualizer</h1>
            <p className="text-slate-300 text-sm mt-1">
              Visualizing noise reduction in high-dimensional covariance matrices (p={nFeatures}, n={nSamples})
            </p>
          </div>
          <button 
            onClick={generateData}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors text-sm font-medium"
          >
            <RefreshCw size={16} />
            Regenerate Noise
          </button>
        </div>

        {/* Content */}
        <div className="p-8">
          
          <div className="flex flex-col md:flex-row justify-center items-start gap-12 mb-8">
            
            {/* Left: Sample Covariance */}
            <div className="flex flex-col items-center">
              <h3 className="text-lg font-semibold text-slate-700 mb-2">Sample Covariance (S)</h3>
              <div className="relative group">
                <canvas 
                  ref={canvasRefRaw} 
                  className="border border-slate-300 rounded shadow-sm cursor-crosshair"
                />
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/50 rounded text-white text-xs pointer-events-none">
                  Raw Noise
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-3 text-center max-w-[300px]">
                Standard Maximum Likelihood Estimator. <br/>
                Notice the "noisy" off-diagonal elements (red/blue specks) indicating spurious correlations.
              </p>
            </div>

            {/* Right: Shrunk Covariance */}
            <div className="flex flex-col items-center">
              <h3 className="text-lg font-semibold text-slate-700 mb-2">Shrinkage Estimator</h3>
              <div className="relative group">
                <canvas 
                  ref={canvasRefShrunk} 
                  className="border border-slate-300 rounded shadow-sm cursor-crosshair"
                />
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/50 rounded text-white text-xs pointer-events-none">
                  Regularized
                </div>
              </div>
               <p className="text-xs text-slate-500 mt-3 text-center max-w-[300px]">
                Values "shrunk" towards a diagonal target. <br/>
                Off-diagonal noise is dampened, reducing estimation error.
              </p>
            </div>

          </div>

          {/* Controls */}
          <div className="bg-slate-100 rounded-lg p-6 border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <label className="text-sm font-bold text-slate-700">Shrinkage Intensity (Alpha)</label>
                <div className="group relative">
                  <Info size={16} className="text-slate-400 cursor-help" />
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 bg-slate-800 text-white text-xs p-2 rounded hidden group-hover:block z-10">
                    Alpha determines how much we shrink the sample covariance towards the identity matrix. Ledoit-Wolf automatically calculates the optimal value for this.
                  </div>
                </div>
              </div>
              <span className="text-sm font-mono font-bold text-blue-600">{shrinkageAlpha.toFixed(2)}</span>
            </div>
            
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.01"
              value={shrinkageAlpha}
              onChange={(e) => setShrinkageAlpha(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-300 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            
            <div className="flex justify-between text-xs text-slate-500 mt-2 font-mono">
              <span>0.0 (Pure Sample Covariance)</span>
              <span>1.0 (Target / Diagonal)</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default CovarianceApp;
