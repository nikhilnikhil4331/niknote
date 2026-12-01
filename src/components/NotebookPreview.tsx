import { effectsBackground, pageTilt, penClass } from '@/components/paper/PaperEffects';
import React, { useMemo, forwardRef, useImperativeHandle, useRef, useState, useEffect, memo } from 'react';
import { NoteLine } from '@/types/noteLine';
import { NoteSettings, FONT_OPTIONS, PAGE_SIZE_OPTIONS } from '@/types/notes';
import { useIsMobile } from '@/hooks/use-mobile';
import { DEFAULT_RESPONSIVE_MARGINS, calculateLinesPerPage } from '@/hooks/useResponsiveMargins';
import { HandwritingLine } from './HandwritingLine';
import { InlineContent } from '@/types/noteLine';
import { InlineContentRenderer } from './InlineContentRenderer';
import { HandwritingDNA } from '@/components/handwriting-dna/HandwritingDNAEngine';
import type { Block } from '@/types/block';
import { RichBlockPreview } from '@/components/editor/blocks/RichBlockPreview';

interface NotebookPreviewProps {
  lines: NoteLine[];
  settings: NoteSettings;
  realPenMode: boolean;
  pageNumber?: number;
  totalPages?: number;
  forExport?: boolean; // When true, renders at full size without scaling
  inlineContent?: InlineContent[];
  richBlocks?: Block[];
  onUpdateContent?: (id: string, updates: Partial<InlineContent>) => void;
  onDeleteContent?: (id: string) => void;
  dna?: HandwritingDNA;
}

export interface NotebookPreviewHandle {
  getPageElements: () => HTMLElement[];
}

function estimateRichBlockLines(block: Block | undefined, lineSpacing: number, forExport: boolean): number {
  if (!block) return 1;
  const safeLineSpacing = Number.isFinite(lineSpacing) && lineSpacing > 0 ? lineSpacing : 32;
  let estimatedHeight = safeLineSpacing;

  if (block.type === 'image') {
    // Account for the image cap, caption, figure padding and vertical margins.
    estimatedHeight = forExport ? 280 : 310;
  } else if (block.type === 'chart') {
    // Read-only chart includes a title, 200px plot, status line and card chrome.
    estimatedHeight = 336;
  } else if (block.type === 'table') {
    // Header + footer, outer preview wrapper, and one ~38px row per source row.
    const rowCount = block.tableData?.rows.length || 0;
    estimatedHeight = 130 + rowCount * 38;
  }

  return Math.max(1, Math.ceil(estimatedHeight / safeLineSpacing));
}

// Page component - memoized for performance
const NotebookPage = memo<{
  pageLines: NoteLine[];
  richBlocks: Block[];
  pageLineOffset: number;
  pageIndex: number;
  totalPageCount: number;
  linesPerPage: number;
  settings: NoteSettings;
  realPenMode: boolean;
  fontClass: string;
  paperStyle: React.CSSProperties;
  margins: { top: number; right: number; bottom: number; left: number };
  sizeConfig: { width: number; height: number };
  showSpiral: boolean;
  showHolePunches: boolean;
  showCornellLayout: boolean;
  isBlueprint: boolean;
  isKraft: boolean;
  isVintage: boolean;
  pageRef: React.RefCallback<HTMLDivElement>;
  scale: number;
  forExport: boolean;
  dna?: HandwritingDNA;
}>(({
  pageLines,
  richBlocks,
  pageLineOffset,
  pageIndex,
  totalPageCount,
  linesPerPage,
  settings,
  realPenMode,
  fontClass,
  paperStyle,
  margins,
  sizeConfig,
  showSpiral,
  showHolePunches,
  showCornellLayout,
  isBlueprint,
  isKraft,
  isVintage,
  pageRef,
  scale,
  forExport,
  dna,
}) => {
  const getTextColor = (): string => {
    if (isBlueprint) return 'hsl(200 80% 80%)';
    if (isKraft) return 'hsl(30 15% 25%)';
    return 'hsl(222 47% 11%)'; // Foreground color
  };

  return (
    <div
      className={`${forExport ? '' : 'animate-scale-in hover-lift'} origin-top`}
      style={{ 
        width: `${sizeConfig.width}px`,
        // CRITICAL: Never export scaled pages (causes tiny-corner output)
        transform: [!forExport && scale < 1 ? `scale(${scale})` : '', !forExport && pageTilt(settings.paperEffects, pageIndex) ? `rotate(${pageTilt(settings.paperEffects, pageIndex)}deg)` : ''].join(' ').trim() || undefined,
        transformOrigin: 'top center',
        marginBottom: !forExport && scale < 1 ? `${-(sizeConfig.height * (1 - scale))}px` : undefined,
        animationDelay: forExport ? undefined : `${pageIndex * 50}ms`,
      }}
    >
      <div
        ref={pageRef}
        data-export-page="true"
        data-tilt={pageTilt(settings.paperEffects, pageIndex) || undefined}
        className={`w-full paper-shadow relative overflow-hidden ${penClass(settings.penType)} ${isBlueprint ? 'rounded-none' : ''}`}
        style={{
          ...paperStyle,
          ...effectsBackground(settings.paperEffects, pageIndex, paperStyle),
          aspectRatio: `${sizeConfig.width}/${sizeConfig.height}`,
          // CRITICAL: Lock exact A4 pixel height for export so html2canvas captures 1:1
          height: forExport ? `${sizeConfig.height}px` : undefined,
          paddingTop: `${margins.top}px`,
          paddingRight: `${margins.right}px`,
          paddingBottom: `${margins.bottom}px`,
          paddingLeft: showSpiral ? `${margins.left + 30}px` : `${margins.left}px`,
        }}
      >
        {/* Spiral binding */}
        {showSpiral && (
          <div className="absolute left-0 top-0 bottom-0 w-8 flex flex-col items-center justify-start pt-4 gap-3" style={{ background: 'linear-gradient(to right, #d1d5db, #e5e7eb)' }}>
            {Array.from({ length: 25 }).map((_, i) => (
              <div 
                key={i} 
                className="w-5 h-5 rounded-full border-2"
                style={{ 
                  borderColor: '#6b7280',
                  backgroundColor: '#ffffff',
                  boxShadow: 'inset 1px 1px 3px rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.1)',
                }}
              />
            ))}
          </div>
        )}

        {/* Hole punches */}
        {showHolePunches && (
          <div className="absolute left-3 top-0 bottom-0 flex flex-col items-center justify-center gap-[180px]">
            {[0, 1, 2].map((i) => (
              <div 
                key={i} 
                className="w-6 h-6 rounded-full"
                style={{ 
                  backgroundColor: 'rgba(156, 163, 175, 0.2)',
                  boxShadow: 'inset 2px 2px 4px rgba(0,0,0,0.2), inset -1px -1px 2px rgba(255,255,255,0.1)',
                }}
              />
            ))}
          </div>
        )}

        {/* Cornell notes layout */}
        {showCornellLayout && (
          <>
            <div className="absolute top-[80px] bottom-[120px] w-0.5" style={{ left: '25%', backgroundColor: 'hsla(0, 65%, 60%, 0.6)' }} />
            <div className="absolute left-0 right-0 h-0.5" style={{ bottom: '120px', backgroundColor: 'hsla(0, 65%, 60%, 0.6)' }} />
            <div className="absolute text-[8px] font-medium uppercase tracking-wider" style={{ top: '65px', left: '10px', color: 'rgba(107, 114, 128, 0.5)' }}>Cues</div>
            <div className="absolute text-[8px] font-medium uppercase tracking-wider" style={{ top: '65px', left: '27%', color: 'rgba(107, 114, 128, 0.5)' }}>Notes</div>
            <div className="absolute text-[8px] font-medium uppercase tracking-wider" style={{ bottom: '105px', left: '10px', color: 'rgba(107, 114, 128, 0.5)' }}>Summary</div>
          </>
        )}

        {/* Margin line - only show if explicitly enabled */}
        {settings.showMarginLine && margins.left > 30 && !showSpiral && (
          <div className="absolute top-0 bottom-0 w-0.5" style={{ left: `${margins.left - 10}px`, backgroundColor: 'hsla(0, 65%, 60%, 0.4)' }} />
        )}

        {/* Vintage paper effects */}
        {isVintage && (
          <>
            <div className="absolute inset-0 pointer-events-none opacity-20" style={{ background: 'linear-gradient(to bottom right, rgba(120, 53, 15, 0.2), transparent, rgba(120, 53, 15, 0.1))' }} />
            <div className="absolute top-0 left-0 right-0 h-2" style={{ background: 'linear-gradient(to bottom, rgba(120, 53, 15, 0.1), transparent)' }} />
            <div className="absolute bottom-0 left-0 right-0 h-3" style={{ background: 'linear-gradient(to top, rgba(120, 53, 15, 0.15), transparent)' }} />
          </>
        )}

        {/* Header */}
        {settings.headerFooter.showHeader && (
          <div className={`${fontClass} text-sm mb-4 flex justify-between`} style={{ fontSize: settings.fontSize * 0.6, color: getTextColor() }}>
            {settings.headerFooter.name && <span>Name: {settings.headerFooter.name}</span>}
            {settings.headerFooter.rollNo && <span>Roll No: {settings.headerFooter.rollNo}</span>}
            {settings.headerFooter.subject && <span>Subject: {settings.headerFooter.subject}</span>}
          </div>
        )}

        {/* Lines content with handwriting animation - CRITICAL: Flow-based layout with flex-direction: column */}
        <div 
          className="leading-relaxed" 
          style={{ 
            fontSize: `${settings.fontSize}px`, 
            marginLeft: showCornellLayout ? '26%' : 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 0, // Lines manage their own spacing via lineHeight
          }}
        >
          {pageLines.map((line, lineIndex) => {
            const globalLineIndex = pageLineOffset + lineIndex;
            const richBlock = line.richBlockId
              ? richBlocks.find((block) => block.id === line.richBlockId)
              : undefined;
            return (
              <React.Fragment key={line.id}>
                {richBlock ? (
                  <RichBlockPreview block={richBlock} forExport={forExport} />
                ) : (
                  <HandwritingLine
                    line={line}
                    lineIndex={globalLineIndex}
                    settings={settings}
                    realPenMode={realPenMode}
                    fontClass={fontClass}
                    isNewText={false}
                    dna={dna}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Page number - always shown, centered at bottom */}
        {settings.headerFooter.showPageNumber && (
          <div 
            className={`absolute left-0 right-0 ${fontClass} text-center`}
            style={{ 
              bottom: `${Math.min(margins.bottom - 20, 16)}px`,
              fontSize: settings.fontSize * 0.5, 
              color: getTextColor(),
              paddingLeft: margins.left,
              paddingRight: margins.right,
            }}
          >
            <span>Page {pageIndex + 1} of {totalPageCount}</span>
          </div>
        )}
      </div>
    </div>
  );
});

NotebookPage.displayName = 'NotebookPage';

export const NotebookPreview = forwardRef<NotebookPreviewHandle, NotebookPreviewProps>(
  ({ lines, settings, realPenMode, forExport = false, inlineContent, richBlocks = [], onUpdateContent, onDeleteContent, dna }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
    const isMobile = useIsMobile();
    const [containerWidth, setContainerWidth] = useState(0);

    const fontClass = FONT_OPTIONS.find(f => f.value === settings.font)?.className || 'font-handwriting-1';
    const sizeConfig = PAGE_SIZE_OPTIONS.find(s => s.value === settings.pageSize) || PAGE_SIZE_OPTIONS[0];
    
    // Use responsive margins - for export, always use desktop margins
    const margins = useMemo(() => {
      if (forExport) {
        return DEFAULT_RESPONSIVE_MARGINS.desktop;
      }
      return isMobile ? DEFAULT_RESPONSIVE_MARGINS.mobile : DEFAULT_RESPONSIVE_MARGINS.desktop;
    }, [isMobile, forExport]);

    // Calculate lines per page with proper margins
    const linesPerPage = useMemo(() => {
      return calculateLinesPerPage(
        sizeConfig.height,
        settings.lineSpacing,
        margins,
        settings.headerFooter.showHeader,
        settings.headerFooter.showPageNumber
      );
    }, [sizeConfig.height, settings.lineSpacing, margins, settings.headerFooter.showHeader, settings.headerFooter.showPageNumber]);

    // Calculate scale to fit page in container
    useEffect(() => {
      if (forExport) return; // Don't scale for export
      
      const updateWidth = () => {
        if (containerRef.current) {
          setContainerWidth(containerRef.current.clientWidth);
        }
      };
      updateWidth();
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }, [forExport]);

    // Calculate the scale factor to fit the page within container
    const scale = useMemo(() => {
      if (forExport) return 1;
      if (!containerWidth || containerWidth <= 0) return 1;
      
      const padding = isMobile ? 24 : 48;
      const availableWidth = containerWidth - padding;
      const pageWidth = sizeConfig.width;
      
      if (availableWidth < pageWidth) {
        return Math.max(0.4, availableWidth / pageWidth);
      }
      return 1;
    }, [containerWidth, sizeConfig.width, isMobile, forExport]);

    // Rich media take more space than a handwritten text line. Estimate their
    // height while paginating so charts, tables and images do not silently
    // overlap the page number or get cut at the bottom of a paper sheet.
    const pages = useMemo(() => {
      const result: NoteLine[][] = [];
      const effectiveLinesPerPage = Math.max(1, linesPerPage);
      const blocksById = new Map(richBlocks.map((block) => [block.id, block]));
      let page: NoteLine[] = [];
      let usedLines = 0;

      for (const line of lines) {
        const weight = estimateRichBlockLines(
          line.richBlockId ? blocksById.get(line.richBlockId) : undefined,
          settings.lineSpacing,
          forExport,
        );
        if (page.length > 0 && usedLines + weight > effectiveLinesPerPage) {
          result.push(page);
          page = [];
          usedLines = 0;
        }
        page.push(line);
        usedLines += weight;
      }
      if (page.length) result.push(page);

      // Always have at least one page
      return result.length > 0 ? result : [[]];
    }, [lines, linesPerPage, richBlocks, settings.lineSpacing, forExport]);

    const pageLineOffsets = useMemo(() => {
      let offset = 0;
      return pages.map((page) => {
        const pageOffset = offset;
        offset += page.length;
        return pageOffset;
      });
    }, [pages]);

    useImperativeHandle(ref, () => ({
      getPageElements: () => {
        return pageRefs.current.filter((el): el is HTMLDivElement => el !== null);
      },
    }));

    const showSpiral = settings.pageStyle === 'spiral';
    const showHolePunches = settings.pageStyle === 'hole-punched';
    const showCornellLayout = settings.pageStyle === 'cornell';
    const isBlueprint = settings.pageStyle === 'blueprint';
    const isKraft = settings.pageStyle === 'kraft';
    const isVintage = settings.pageStyle === 'vintage';

    const paperStyle = useMemo<React.CSSProperties>(() => {
      const pureWhite = '#FFFFFF';
      const lineColor = 'hsl(210, 35%, 85%)';
      
      switch (settings.pageStyle) {
        case 'ruled':
          return {
            backgroundColor: pureWhite,
            backgroundImage: `linear-gradient(transparent 31px, ${lineColor} 31px, ${lineColor} 32px)`,
            backgroundSize: '100% 32px',
          };
        case 'single-line':
          return {
            backgroundColor: pureWhite,
            backgroundImage: `linear-gradient(transparent 47px, ${lineColor} 47px, ${lineColor} 48px)`,
            backgroundSize: '100% 48px',
          };
        case 'graph':
          return {
            backgroundColor: pureWhite,
            backgroundImage: `linear-gradient(0deg, transparent 19px, ${lineColor} 19px, ${lineColor} 20px), linear-gradient(90deg, transparent 19px, ${lineColor} 19px, ${lineColor} 20px)`,
            backgroundSize: '20px 20px',
          };
        case 'dotted':
          return {
            backgroundColor: pureWhite,
            backgroundImage: `radial-gradient(circle, ${lineColor} 1px, transparent 1px)`,
            backgroundSize: '20px 20px',
          };
        case 'college':
          return {
            backgroundColor: pureWhite,
            backgroundImage: `linear-gradient(transparent 23px, ${lineColor} 23px, ${lineColor} 24px)`,
            backgroundSize: '100% 24px',
          };
        case 'legal':
          return {
            backgroundColor: '#FFFDE7',
            backgroundImage: 'linear-gradient(transparent 31px, hsl(210, 40%, 70%) 31px, hsl(210, 40%, 70%) 32px)',
            backgroundSize: '100% 32px',
          };
        case 'spiral':
        case 'hole-punched':
          return {
            backgroundColor: pureWhite,
            backgroundImage: `linear-gradient(transparent 31px, ${lineColor} 31px, ${lineColor} 32px)`,
            backgroundSize: '100% 32px',
          };
        case 'vintage':
          return {
            backgroundColor: '#F5E6D3',
            backgroundImage: 'linear-gradient(transparent 31px, hsl(25, 30%, 70%) 31px, hsl(25, 30%, 70%) 32px)',
            backgroundSize: '100% 32px',
          };
        case 'kraft':
          return {
            backgroundColor: '#C4A77D',
            backgroundImage: 'linear-gradient(transparent 31px, hsl(30, 25%, 45%) 31px, hsl(30, 25%, 45%) 32px)',
            backgroundSize: '100% 32px',
          };
        case 'blueprint':
          return {
            backgroundColor: '#1E3A5F',
            backgroundImage: 'linear-gradient(0deg, transparent 19px, hsl(210, 50%, 45%) 19px, hsl(210, 50%, 45%) 20px), linear-gradient(90deg, transparent 19px, hsl(210, 50%, 45%) 19px, hsl(210, 50%, 45%) 20px)',
            backgroundSize: '20px 20px',
          };
        case 'music-sheet':
          return {
            backgroundColor: pureWhite,
            backgroundSize: '100% 60px',
            backgroundImage: `linear-gradient(transparent 0px, transparent 7px, ${lineColor} 7px, ${lineColor} 8px, transparent 8px, transparent 15px, ${lineColor} 15px, ${lineColor} 16px, transparent 16px, transparent 23px, ${lineColor} 23px, ${lineColor} 24px, transparent 24px, transparent 31px, ${lineColor} 31px, ${lineColor} 32px, transparent 32px, transparent 39px, ${lineColor} 39px, ${lineColor} 40px, transparent 40px, transparent 60px)`,
          };
        case 'cornell':
          return {
            backgroundColor: pureWhite,
            backgroundImage: `linear-gradient(transparent 31px, ${lineColor} 31px, ${lineColor} 32px)`,
            backgroundSize: '100% 32px',
          };
        case 'niknote-paper':
          return {
            backgroundColor: '#fff9eb',
            backgroundImage: [
              'radial-gradient(circle at calc(100% - 30px) 24px, rgba(255, 223, 114,.72) 0 9px, transparent 10px)',
              'linear-gradient(90deg, transparent 0 48px, rgba(200,63,88,.32) 48px 50px, transparent 50px)',
              'linear-gradient(transparent 31px, rgba(31, 95, 196,.2) 31px, rgba(31, 95, 196,.2) 32px)',
            ].join(', '),
            backgroundSize: '100% 100%, 100% 100%, 100% 32px',
          };
        case 'plain':
        default:
          return { backgroundColor: pureWhite };
      }
    }, [settings.pageStyle]);

    return (
      <div 
        ref={containerRef} 
        data-preview-container="true"
        className={`h-full overflow-y-auto scroll-smooth relative ${forExport ? 'p-0' : 'p-3 sm:p-6'}`}
      >
        <div className="flex flex-col items-center gap-4 sm:gap-6">
          {pages.map((pageLines, pageIndex) => (
            <NotebookPage
              key={pageIndex}
              pageLines={pageLines}
              richBlocks={richBlocks}
              pageLineOffset={pageLineOffsets[pageIndex] || 0}
              pageIndex={pageIndex}
              totalPageCount={pages.length}
              linesPerPage={linesPerPage}
              settings={settings}
              realPenMode={realPenMode}
              fontClass={fontClass}
              paperStyle={paperStyle}
              margins={margins}
              sizeConfig={sizeConfig}
              showSpiral={showSpiral}
              showHolePunches={showHolePunches}
              showCornellLayout={showCornellLayout}
              isBlueprint={isBlueprint}
              isKraft={isKraft}
              isVintage={isVintage}
              pageRef={(el) => { pageRefs.current[pageIndex] = el; }}
              scale={scale}
              forExport={forExport}
              dna={dna}
            />
          ))}

          {/* Inline content (images/diagrams) - shown below pages */}
          {inlineContent && inlineContent.length > 0 && (
            <div className="w-full max-w-[595px] p-4 flex flex-wrap gap-3 justify-center bg-muted/30 rounded-xl border border-border/50">
              {inlineContent.map((content) => (
                <InlineContentRenderer
                  key={content.id}
                  content={content}
                  onUpdate={onUpdateContent}
                  onDelete={onDeleteContent}
                  editable={!forExport}
                />
              ))}
            </div>
          )}

          {/* Empty state */}
          {!forExport && (lines.length === 0 || lines.every((line) => !line.text && !line.richBlockId)) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none animate-fade-in">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ backgroundColor: 'rgba(107, 114, 128, 0.1)' }}>
                <svg className="w-8 h-8" style={{ color: 'rgba(107, 114, 128, 0.5)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </div>
              <h3 className="font-medium mb-1" style={{ color: 'hsl(222, 47%, 11%)' }}>Start Writing</h3>
              <p className="text-sm max-w-[240px]" style={{ color: 'rgba(107, 114, 128, 0.7)' }}>
                Type in the notebook on the left to see your handwritten notes appear here
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }
);

NotebookPreview.displayName = 'NotebookPreview';
