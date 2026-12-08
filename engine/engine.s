; =====================================================================
;  Engine Room - runtime engine for the PC Engine / TurboGrafx-16
;  Assembler: ca65 (cc65 suite), CPU HuC6280
;
;  The engine is data driven.  The ROM builder appends a data image
;  (banks 2-4, mapped at $6000-$BFFF) that starts with the header below,
;  plus graphics / map banks that are paged in at $C000 (MPR6).
;
;  IMPORTANT HuC6280 note: the I/O page is mapped at $0000-$1FFF and the
;  zero page lives at $2000.  Absolute addresses below $0100 (the VDC
;  ports) must be forced with the "a:" prefix, and zero-page variables
;  must never be used with ",y" indexing (that would hit the I/O page).
; =====================================================================
        .setcpu "HuC6280"

; ---------------------------------------------------------------- hardware
VDC_AR      = $0000
VDC_DL      = $0002
VDC_DH      = $0003
VCE_CR      = $0400
VCE_CTAL    = $0402
VCE_CTAH    = $0403
VCE_CTWL    = $0404
PSG_CH      = $0800
PSG_MVOL    = $0801
PSG_FL      = $0802
PSG_FH      = $0803
PSG_CTRL    = $0804
PSG_BAL     = $0805
PSG_WAVE    = $0806
PSG_NOISE   = $0807
PSG_LFOF    = $0808
PSG_LFOC    = $0809
TMR_CTRL    = $0C01
JOYPORT     = $1000
IRQ_DIS     = $1402
IRQ_ACK     = $1403

; ---------------------------------------------------------------- layout
DATA        = $6000             ; data header
WIN         = $C000             ; bank window (MPR6)
MAX_OBJ     = 32

; data header offsets
H_NSCENES   = 4
H_START     = 5
H_NTIMERS   = 6
H_PAL       = 8
H_VLIST     = 10
H_TYPES     = 12
H_SCENES    = 14
H_TFLAGS    = 16
H_GEVENTS   = 18
H_SFX       = 20
H_TIMERS    = 22
H_HUD       = 24
H_CTRINIT   = 26
H_DIGITS    = 28
H_MUSIC     = 30
NMUSCH      = 5                 ; music channels 0-4, sound effects on 5

; object type record (32 bytes)
T_MOVE      = 0
T_SPEED     = 1
T_GRAV      = 3
T_JUMP      = 5
T_MAXFALL   = 7
T_FRAMES    = 9
T_NFRAMES   = 11
T_ANIMSPD   = 12
T_PAL       = 13
T_FLAGS     = 14
T_HX        = 15
T_HY        = 16
T_HW        = 17
T_HH        = 18
T_ATTRHI    = 19
T_DIR       = 20
T_W         = 21
T_H         = 22

; type flags
F_SOLIDBG   = $01
F_CAMERA    = $02
F_KILLOUT   = $04
F_FLIP      = $08
F_FRONT     = $10
F_PLAYER    = $20
F_ANIMALWAYS= $40
F_STAYIN    = $80

; tile flags
TF_SOLID    = $01
TF_PLATFORM = $02

; object state bits
ST_GROUND   = $01
ST_HITX     = $02
ST_HITY     = $04
ST_WASGROUND= $10

; movement types
MV_STATIC   = 0
MV_EIGHT    = 1
MV_PLATFORM = 2
MV_BOUNCE   = 3
MV_PATH     = 4
MV_PATV     = 5
MV_CHASE    = 6
MV_LINEAR   = 7
MV_HELI     = 8
NMOVES      = 9

; joypad bits
PAD_I       = $01
PAD_II      = $02
PAD_SEL     = $04
PAD_RUN     = $08
PAD_UP      = $10
PAD_RIGHT   = $20
PAD_DOWN    = $40
PAD_LEFT    = $80

; event condition opcodes
C_COLLIDE   = 1
C_EACH      = 2
C_OUTSIDE   = 3
C_TOUCH     = 4
NCONDS      = 16

; ---------------------------------------------------------------- macros
.macro LDW dst, src
        lda src
        sta dst
        lda src+1
        sta dst+1
.endmacro

; ---------------------------------------------------------------- zero page
        .zeropage
t0:         .res 1
t1:         .res 1
t2:         .res 1
t3:         .res 1
t4:         .res 1
t5:         .res 1
t6:         .res 1
t7:         .res 1
ptr:        .res 2
ptr2:       .res 2
tp:         .res 2
cx:         .res 2
cy:         .res 2
cp:         .res 2
ap:         .res 2
evp:        .res 2
restp:      .res 2
satp:       .res 2
args:       .res 10
vbl:        .res 1
frame:      .res 1
pad:        .res 1
padold:     .res 1
padpress:   .res 1
selA:       .res 1
selB:       .res 1
camx:       .res 2
camy:       .res 2
worldw:     .res 2
worldh:     .res 2
rnd:        .res 2
curscene:   .res 1
pending:    .res 1
scene_first:.res 1
hudoff:     .res 1
d_types:    .res 2
d_scenes:   .res 2
tflags:     .res 2
d_gev:      .res 2
d_sev:      .res 2
d_sfx:      .res 2
d_timers:   .res 2
d_hud:      .res 2
ntimers:    .res 1
nscenes:    .res 1
player:     .res 1
camobj:     .res 1
it_i:       .res 1
it_j:       .res 1
it_k:       .res 1
it_ta:      .res 1
it_tb:      .res 1
ev_size:    .res 1
c_op:       .res 1
a_op:       .res 1
nargs:      .res 1
hastgt:     .res 1
satn:       .res 1
sfx_len:    .res 1
sfx_per:    .res 2
sfx_dlt:    .res 2
sfx_vol:    .res 1
sfx_dec:    .res 1
sfx_dct:    .res 1
sfx_noise:  .res 1
sfx_wave:   .res 1
dig:        .res 5
mus_on:     .res 1
mus_cur:    .res 1
mus_bank:   .res 1
mus_save:   .res 1
mus_tempo:  .res 1
mus_tick:   .res 1
mus_ord:    .res 1
mus_nord:   .res 1
mus_loop:   .res 1
mus_row:    .res 1
mus_plen:   .res 1
msong:      .res 2
mptr:       .res 2
mwp:        .res 2
iptr:       .res 2
d_instr:    .res 2
d_scmus:    .res 2
d_songs:    .res 2
sa_tx:      .res 1
sa_i:       .res 1
t5save:     .res 1
brk_hi:     .res 1
brk_idx:    .res 1
brk_mask:   .res 1
brk_bits:   .res 1
brk_n:      .res 1
auto_cnt:   .res 1
auto_pad:   .res 1
auto_pos:   .res 1

; ---------------------------------------------------------------- RAM
        .bss
o_type:     .res MAX_OBJ        ; $FF = free slot
o_xf:       .res MAX_OBJ
o_xl:       .res MAX_OBJ
o_xh:       .res MAX_OBJ
o_yf:       .res MAX_OBJ
o_yl:       .res MAX_OBJ
o_yh:       .res MAX_OBJ
o_vxl:      .res MAX_OBJ
o_vxh:      .res MAX_OBJ
o_vyl:      .res MAX_OBJ
o_vyh:      .res MAX_OBJ
o_dir:      .res MAX_OBJ
o_face:     .res MAX_OBJ
o_frame:    .res MAX_OBJ
o_atime:    .res MAX_OBJ
o_state:    .res MAX_OBJ
o_val:      .res MAX_OBJ
hb_ll:      .res MAX_OBJ
hb_lh:      .res MAX_OBJ
hb_rl:      .res MAX_OBJ
hb_rh:      .res MAX_OBJ
hb_tl:      .res MAX_OBJ
hb_th:      .res MAX_OBJ
hb_bl:      .res MAX_OBJ
hb_bh:      .res MAX_OBJ
counters_l: .res 8
counters_h: .res 8
tcount:     .res 16
tfired:     .res 16
m_ptrl:     .res NMUSCH
m_ptrh:     .res NMUSCH
m_wait:     .res NMUSCH
m_inst:     .res NMUSCH
m_perl:     .res NMUSCH
m_perh:     .res NMUSCH
m_envp:     .res NMUSCH
m_on:       .res NMUSCH
m_wave:     .res NMUSCH
cbvec:      .res 2
brk_map:    .res 512            ; 1 bit per map cell: tile broken (reads as tile 0)
brk_ql:     .res 32             ; queued BAT writes (VRAM word address)
brk_qh:     .res 32
itfilt:     .res 2
blk_op:     .res 1              ; self-built "TIA src,dst,len : RTS"
blk_src:    .res 2
blk_dst:    .res 2
blk_len:    .res 2
blk_rts:    .res 1
sat_buf:    .res 512

; =====================================================================
        .segment "CODE"
; =====================================================================
reset:
        sei
        csh
        cld
        ldx #$FF
        txs
        lda #$FF
        tam #$01                ; MPR0 = I/O page
        lda #$F8
        tam #$02                ; MPR1 = work RAM
        lda #$01
        tam #$04                ; MPR2 = engine bank 1
        lda #$02
        tam #$08                ; MPR3..5 = data banks
        lda #$03
        tam #$10
        lda #$04
        tam #$20
        lda #$05
        tam #$40                ; MPR6 = window
        lda #$07
        sta IRQ_DIS             ; all interrupts off for now
        stz TMR_CTRL
        stz $2000               ; clear zero page
        tii $2000, $2001, $00FF
        stz $2200               ; clear work RAM (not the stack page)
        tii $2200, $2201, $1DFF

        lda #$E3                ; TIA opcode
        sta blk_op
        lda #$60                ; RTS
        sta blk_rts

        jsr vdc_init
        jsr vram_clear
        jsr psg_init

        LDW d_types,  DATA+H_TYPES
        LDW d_scenes, DATA+H_SCENES
        LDW tflags,   DATA+H_TFLAGS
        LDW d_gev,    DATA+H_GEVENTS
        LDW d_sfx,    DATA+H_SFX
        LDW d_timers, DATA+H_TIMERS
        LDW d_hud,    DATA+H_HUD
        lda DATA+H_NTIMERS
        sta ntimers
        lda DATA+H_NSCENES
        sta nscenes
        lda #$5A
        sta rnd
        lda #$A5
        sta rnd+1

        jsr music_init
        jsr load_palettes
        jsr load_vram_list
        jsr init_counters
        lda DATA+H_START
        jsr load_scene

        lda #$05                ; enable VDC interrupt only
        sta IRQ_DIS
        cli

main_loop:
        jsr wait_vbl
        jsr flush_brk
        jsr upload_sat
        jsr set_scroll
        jsr sfx_update
        jsr music_update
        jsr read_pad
        jsr rand
        jsr update_timers
        jsr find_special
        jsr update_objects
        jsr compute_hitboxes
        jsr run_events
        stz scene_first
        lda pending
        cmp #$FF
        beq @nochange
        jsr load_scene
@nochange:
        jsr find_special
        jsr update_camera
        jsr build_sat
        inc frame
        jmp main_loop

; ---------------------------------------------------------------- interrupts
irq1:
        pha
        lda a:VDC_AR            ; read status = acknowledge
        and #$20                ; vertical blank?
        beq @out
        inc vbl
@out:   pla
        rti

timer_irq:
        sta IRQ_ACK
        rti

irq2:
nmi:
        rti

; ---------------------------------------------------------------- video
vdc_init:
        ldx #0
@l:     lda vdc_tab,x
        cmp #$FF
        beq @d
        sta a:VDC_AR
        lda vdc_tab+1,x
        sta a:VDC_DL
        lda vdc_tab+2,x
        sta a:VDC_DH
        inx
        inx
        inx
        bra @l
@d:     stz VCE_CR              ; 5.37 MHz dot clock (256 px wide)
        rts

vdc_tab:
        .byte $05, $00, $00     ; CR    off
        .byte $06, $00, $00     ; RCR
        .byte $07, $00, $00     ; BXR
        .byte $08, $00, $00     ; BYR
        .byte $09, $50, $00     ; MWR   64x64 virtual screen
        .byte $0A, $02, $02     ; HSR
        .byte $0B, $1F, $04     ; HDR   256 px
        .byte $0C, $02, $0F     ; VPR
        .byte $0D, $EF, $00     ; VDW   240 lines
        .byte $0E, $03, $00     ; VCR
        .byte $0F, $10, $00     ; DCR   auto SATB DMA
        .byte $13, $00, $7F     ; SATB  at $7F00
        .byte $FF

vram_clear:
        st0 #$00
        st1 #$00
        st2 #$00
        st0 #$02
        ldy #$80
        clx
@l:     st1 #$00
        st2 #$00
        dex
        bne @l
        dey
        bne @l
        rts

load_palettes:
        stz VCE_CTAL
        stz VCE_CTAH
        LDW blk_src, DATA+H_PAL
        lda #<VCE_CTWL
        sta blk_dst
        lda #>VCE_CTWL
        sta blk_dst+1
        stz blk_len
        lda #$04                ; 1024 bytes
        sta blk_len+1
        jmp blk_op

; list of (bank, src16, vram16, bytes16), terminated by bank 0
load_vram_list:
        LDW ptr, DATA+H_VLIST
@l:     lda (ptr)
        beq @d
        tam #$40
        ldy #1
        lda (ptr),y
        sta blk_src
        iny
        lda (ptr),y
        sta blk_src+1
        st0 #$00
        iny
        lda (ptr),y
        sta a:VDC_DL
        iny
        lda (ptr),y
        sta a:VDC_DH
        st0 #$02
        iny
        lda (ptr),y
        sta blk_len
        iny
        lda (ptr),y
        sta blk_len+1
        lda #<VDC_DL
        sta blk_dst
        stz blk_dst+1
        jsr blk_op
        clc
        lda ptr
        adc #7
        sta ptr
        bcc @l
        inc ptr+1
        bra @l
@d:     rts

wait_vbl:
        lda vbl
@w:     cmp vbl
        beq @w
        rts

upload_sat:
        st0 #$00
        st1 #$00
        st2 #$7F
        st0 #$02
        lda #<sat_buf
        sta blk_src
        lda #>sat_buf
        sta blk_src+1
        lda #<VDC_DL
        sta blk_dst
        stz blk_dst+1
        stz blk_len
        lda #$02                ; 512 bytes
        sta blk_len+1
        jmp blk_op

; write tile 0 (palette 0) into the BAT for every broken cell queued this frame
flush_brk:
        ldx brk_n
        beq @d
@l:     dex
        st0 #$00
        lda brk_ql,x
        sta a:VDC_DL
        lda brk_qh,x
        sta a:VDC_DH
        st0 #$02
        st1 #$00
        st2 #$01
        cpx #0
        bne @l
        stz brk_n
@d:     rts

set_scroll:
        st0 #$07
        lda camx
        sta a:VDC_DL
        lda camx+1
        sta a:VDC_DH
        st0 #$08
        lda camy
        sta a:VDC_DL
        lda camy+1
        sta a:VDC_DH
        rts

; ---------------------------------------------------------------- input
read_pad:
        lda pad
        sta padold
.ifdef AUTOTEST
        ; scripted joypad for automated testing: (frames, pad) pairs, 0 = loop
        lda auto_cnt
        bne @run
@nxt:   ldy auto_pos
        lda auto_script,y
        bne @ld
        stz auto_pos
        bra @nxt
@ld:    sta auto_cnt
        lda auto_script+1,y
        sta auto_pad
        iny
        iny
        sty auto_pos
@run:   dec auto_cnt
        lda auto_pad
        sta pad
        jmp @edge
.endif
        lda #$01
        sta JOYPORT
        lda #$03
        sta JOYPORT
        lda #$01
        sta JOYPORT
        pha
        pla
        nop
        nop
        lda JOYPORT             ; directions (SEL=1)
        and #$0F
        asl a
        asl a
        asl a
        asl a
        sta t0
        stz JOYPORT
        pha
        pla
        nop
        nop
        lda JOYPORT             ; buttons (SEL=0)
        and #$0F
        ora t0
        eor #$FF                ; active high
        sta pad
@edge:  lda padold
        eor #$FF
        and pad
        sta padpress
        rts

.ifdef AUTOTEST
auto_script:
.ifdef AUTOSCRIPT
        .include "autoscript.inc"
.else
        .byte 60, $00           ; wait
        .byte 30, PAD_RIGHT     ; walk right
        .byte 18, PAD_RIGHT|PAD_I ; jump (held) onto the first plank
        .byte 30, $00
        .byte 1,  PAD_II        ; shoot
        .byte 30, $00
        .byte 18, PAD_I|PAD_RIGHT ; jump to upper plank
        .byte 40, $00
        .byte 0
.endif
.endif

rand:
        lda rnd
        ora rnd+1
        bne @g
        inc rnd
@g:     lsr rnd+1
        ror rnd
        bcc @d
        lda rnd+1
        eor #$B4
        sta rnd+1
@d:     lda rnd
        eor frame
        rts

; ---------------------------------------------------------------- scenes
; A = scene number
load_scene:
        sta curscene
        lda #$FF
        sta pending
        ldx #0                  ; no broken tiles in a fresh scene
@bz:    stz brk_map,x
        stz brk_map+256,x
        inx
        bne @bz
        stz brk_n
        st0 #$05                ; display off, keep vblank irq
        st1 #$08
        st2 #$00
        lda curscene
        asl a
        asl a
        asl a
        clc
        adc d_scenes
        sta ptr
        lda d_scenes+1
        adc #0
        sta ptr+1
        lda (ptr)               ; map bank
        tam #$40
        st0 #$00                ; BAT <- 8 KB map
        st1 #$00
        st2 #$00
        st0 #$02
        stz blk_src
        lda #>WIN
        sta blk_src+1
        lda #<VDC_DL
        sta blk_dst
        stz blk_dst+1
        stz blk_len
        lda #$20
        sta blk_len+1
        jsr blk_op
        ; world size in pixels
        ldy #1
        lda (ptr),y
        stz worldw+1
        asl a
        rol worldw+1
        asl a
        rol worldw+1
        asl a
        rol worldw+1
        sta worldw
        ldy #2
        lda (ptr),y
        stz worldh+1
        asl a
        rol worldh+1
        asl a
        rol worldh+1
        asl a
        rol worldh+1
        sta worldh
        ldy #7
        lda (ptr),y
        and #$01
        sta hudoff
        ldy #5
        lda (ptr),y
        sta d_sev
        iny
        lda (ptr),y
        sta d_sev+1
        ldy #3
        lda (ptr),y
        sta ptr2
        iny
        lda (ptr),y
        sta ptr2+1
        ; clear objects
        ldx #MAX_OBJ-1
        lda #$FF
@clr:   sta o_type,x
        dex
        bpl @clr
        jsr reset_timers
        ; spawn the scene's instances
        lda (ptr2)
        sta t7
        inc ptr2
        bne @sp
        inc ptr2+1
@sp:    lda t7
        beq @spd
        ldy #1
        lda (ptr2),y
        sta cx
        iny
        lda (ptr2),y
        sta cx+1
        iny
        lda (ptr2),y
        sta cy
        iny
        lda (ptr2),y
        sta cy+1
        iny
        lda (ptr2),y
        sta t0
        lda (ptr2)
        jsr spawn
        clc
        lda ptr2
        adc #6
        sta ptr2
        bcc @nx
        inc ptr2+1
@nx:    dec t7
        bra @sp
@spd:   ldy curscene            ; scene music: $FF keep, $FE stop, else song
        lda (d_scmus),y
        cmp #$FF
        beq @keep
        cmp #$FE
        bne @play
        jsr music_stop
        bra @keep
@play:  jsr music_play
@keep:  lda #1
        sta scene_first
        stz camx
        stz camx+1
        stz camy
        stz camy+1
        jsr find_special
        jsr update_camera
        jsr compute_hitboxes
        st0 #$05                ; display on: BG + sprites + vblank irq
        st1 #$C8
        st2 #$00
        rts

init_counters:
        LDW ptr, DATA+H_CTRINIT
        ldx #0
        ldy #0
@l:     lda (ptr),y
        sta counters_l,x
        iny
        lda (ptr),y
        sta counters_h,x
        iny
        inx
        cpx #8
        bne @l
        rts

reset_timers:
        ldx #0
@l:     cpx ntimers
        beq @d
        txa
        tay
        lda (d_timers),y
        sta tcount,x
        stz tfired,x
        inx
        bra @l
@d:     rts

update_timers:
        ldx #0
@l:     cpx ntimers
        beq @d
        stz tfired,x
        dec tcount,x
        bne @n
        lda #1
        sta tfired,x
        txa
        tay
        lda (d_timers),y
        sta tcount,x
@n:     inx
        bra @l
@d:     rts

; ---------------------------------------------------------------- objects
; tp = d_types + A*32
set_tp:
        stz tp+1
        asl a
        rol tp+1
        asl a
        rol tp+1
        asl a
        rol tp+1
        asl a
        rol tp+1
        asl a
        rol tp+1
        clc
        adc d_types
        sta tp
        lda tp+1
        adc d_types+1
        sta tp+1
        rts

; A = type, cx/cy = position, t0 = direction ($FF = type default)
; out: X = slot, C clear on success
spawn:
        sta t1
        ldx #0
@f:     lda o_type,x
        cmp #$FF
        beq @ok
        inx
        cpx #MAX_OBJ
        bne @f
        sec
        rts
@ok:    lda t1
        sta o_type,x
        jsr set_tp
        lda cx
        sta o_xl,x
        lda cx+1
        sta o_xh,x
        lda cy
        sta o_yl,x
        lda cy+1
        sta o_yh,x
        stz o_xf,x
        stz o_yf,x
        stz o_frame,x
        stz o_atime,x
        stz o_state,x
        stz o_val,x
        stz o_face,x
        lda t0
        cmp #$FF
        bne @dir
        ldy #T_DIR
        lda (tp),y
@dir:   jsr set_dir
        jsr calc_hitbox
        clc
        rts

; X = object, tp set, A = direction 0..3 -> sets dir, facing, velocity
set_dir:
        and #$03
        sta o_dir,x
        cmp #1
        bne @nl
        lda #1
        sta o_face,x
        bra @v
@nl:    cmp #0
        bne @v
        stz o_face,x
@v:     stz o_vxl,x
        stz o_vxh,x
        stz o_vyl,x
        stz o_vyh,x
        ldy #T_MOVE
        lda (tp),y
        cmp #MV_BOUNCE
        beq @bounce
        cmp #MV_PATH
        beq @ph
        cmp #MV_PATV
        beq @pv
        cmp #MV_LINEAR
        beq @lin
        rts
@bounce:
        lda o_dir,x
        cmp #1
        beq @bl
        jsr vx_pos
        bra @by
@bl:    jsr vx_neg
@by:    lda o_dir,x
        cmp #2
        beq @bu
        jmp vy_pos
@bu:    jmp vy_neg
@ph:    lda o_dir,x
        cmp #1
        beq @phl
        jmp vx_pos
@phl:   jmp vx_neg
@pv:    lda o_dir,x
        cmp #2
        beq @pvu
        jmp vy_pos
@pvu:   jmp vy_neg
@lin:   lda o_dir,x
        beq @lr
        cmp #1
        beq @ll
        cmp #2
        beq @lu
        jmp vy_pos
@lr:    jmp vx_pos
@ll:    jmp vx_neg
@lu:    jmp vy_neg

vx_pos: ldy #T_SPEED
        lda (tp),y
        sta o_vxl,x
        iny
        lda (tp),y
        sta o_vxh,x
        rts
vx_neg: ldy #T_SPEED
        sec
        lda #0
        sbc (tp),y
        sta o_vxl,x
        iny
        lda #0
        sbc (tp),y
        sta o_vxh,x
        rts
vy_pos: ldy #T_SPEED
        lda (tp),y
        sta o_vyl,x
        iny
        lda (tp),y
        sta o_vyh,x
        rts
vy_neg: ldy #T_SPEED
        sec
        lda #0
        sbc (tp),y
        sta o_vyl,x
        iny
        lda #0
        sbc (tp),y
        sta o_vyh,x
        rts

neg_vx: sec
        lda #0
        sbc o_vxl,x
        sta o_vxl,x
        lda #0
        sbc o_vxh,x
        sta o_vxh,x
        rts
neg_vy: sec
        lda #0
        sbc o_vyl,x
        sta o_vyl,x
        lda #0
        sbc o_vyh,x
        sta o_vyh,x
        rts

face_from_vx:
        lda o_vxh,x
        bmi @l
        ora o_vxl,x
        beq @d
        stz o_face,x
        stz o_dir,x
        rts
@l:     lda #1
        sta o_face,x
        sta o_dir,x
@d:     rts

; first instances flagged as player / camera target
find_special:
        lda #$FF
        sta player
        sta camobj
        ldx #MAX_OBJ-1
@l:     lda o_type,x
        cmp #$FF
        beq @n
        jsr set_tp
        ldy #T_FLAGS
        lda (tp),y
        sta t0
        and #F_PLAYER
        beq @c
        stx player
@c:     lda t0
        and #F_CAMERA
        beq @n
        stx camobj
@n:     dex
        bpl @l
        rts

update_objects:
        ldx #0
@l:     lda o_type,x
        cmp #$FF
        beq @n
        jsr update_one
@n:     inx
        cpx #MAX_OBJ
        bne @l
        rts

update_one:
        lda o_type,x
        jsr set_tp
        lda o_state,x
        and #ST_GROUND
        beq @st
        lda #ST_WASGROUND
@st:    sta o_state,x
        jsr @disp
        lda o_type,x
        cmp #$FF
        beq @ret
        ldy #T_FLAGS
        lda (tp),y
        and #F_KILLOUT
        beq @an
        jsr check_out
        bcc @an
        lda #$FF
        sta o_type,x
@ret:   rts
@an:    jmp animate
@disp:  ldy #T_MOVE
        lda (tp),y
        cmp #NMOVES
        bcs @none
        asl a
        tay
        lda move_tab+1,y
        pha
        lda move_tab,y
        pha
@none:  rts

move_tab:
        .word mv_static-1, mv_eight-1, mv_platform-1, mv_bounce-1
        .word mv_path-1, mv_patv-1, mv_chase-1, mv_linear-1
        .word mv_heli-1

mv_static:
        rts

mv_eight:
        stz o_vxl,x
        stz o_vxh,x
        stz o_vyl,x
        stz o_vyh,x
        lda pad
        and #PAD_LEFT
        beq @r
        jsr vx_neg
        lda #1
        sta o_face,x
        sta o_dir,x
        bra @v
@r:     lda pad
        and #PAD_RIGHT
        beq @v
        jsr vx_pos
        stz o_face,x
        stz o_dir,x
@v:     lda pad
        and #PAD_UP
        beq @dn
        jsr vy_neg
        lda #2
        sta o_dir,x
        bra @mv
@dn:    lda pad
        and #PAD_DOWN
        beq @mv
        jsr vy_pos
        lda #3
        sta o_dir,x
@mv:    jsr move_x
        jmp move_y

mv_platform:
        stz o_vxl,x
        stz o_vxh,x
        lda pad
        and #PAD_LEFT
        beq @r
        jsr vx_neg
        lda #1
        sta o_face,x
        sta o_dir,x
        bra @g
@r:     lda pad
        and #PAD_RIGHT
        beq @g
        jsr vx_pos
        stz o_face,x
        stz o_dir,x
@g:     jsr apply_gravity
        lda padpress
        and #PAD_I
        beq @mv
        lda o_state,x
        and #ST_WASGROUND
        beq @mv
        ldy #T_JUMP
        sec
        lda #0
        sbc (tp),y
        sta o_vyl,x
        iny
        lda #0
        sbc (tp),y
        sta o_vyh,x
@mv:    lda o_vyh,x             ; short hop when button released
        bpl @go
        lda pad
        and #PAD_I
        bne @go
        lda o_vyh,x
        cmp #$FE
        bcs @go
        lda #$FE
        sta o_vyh,x
        stz o_vyl,x
@go:    jsr move_x
        jsr move_y
        jmp land

mv_bounce:
        jsr move_x
        lda o_state,x
        and #ST_HITX
        beq @y
        jsr neg_vx
@y:     jsr move_y
        lda o_state,x
        and #ST_HITY
        beq @d
        jsr neg_vy
@d:     jmp face_from_vx

mv_path:
        ldy #T_GRAV
        lda (tp),y
        iny
        ora (tp),y
        beq @ng
        jsr apply_gravity
        jsr move_y
        jsr land
@ng:    jsr move_x
        lda o_state,x
        and #ST_HITX
        beq @d
        jsr neg_vx
@d:     jmp face_from_vx

mv_patv:
        jsr move_y
        lda o_state,x
        and #ST_HITY
        beq @d
        jsr neg_vy
@d:     rts

; helicopter: D-pad in 8 directions, sinks at GRAV px/frame when up/down are released
; (so it settles on the ground and "lands"); facing stays left/right
mv_heli:
        stz o_vxl,x
        stz o_vxh,x
        lda pad
        and #PAD_LEFT
        beq @r
        jsr vx_neg
        lda #1
        sta o_face,x
        sta o_dir,x
        bra @v
@r:     lda pad
        and #PAD_RIGHT
        beq @v
        jsr vx_pos
        stz o_face,x
        stz o_dir,x
@v:     lda pad
        and #PAD_UP
        beq @dn
        jsr vy_neg
        bra @mv
@dn:    lda pad
        and #PAD_DOWN
        beq @sink
        jsr vy_pos
        bra @mv
@sink:  ldy #T_GRAV
        lda (tp),y
        sta o_vyl,x
        iny
        lda (tp),y
        sta o_vyh,x
@mv:    jsr move_x
        jmp move_y

mv_chase:
        ldy #T_GRAV             ; with gravity: run along the ground toward the player
        lda (tp),y
        iny
        ora (tp),y
        beq @fly
        jmp mv_gchase
@fly:   stz o_vxl,x
        stz o_vxh,x
        stz o_vyl,x
        stz o_vyh,x
        ldy player
        cpy #$FF
        bne @go
        rts
@go:    sec                     ; dx = player.x - x
        lda o_xl,y
        sbc o_xl,x
        sta t0
        lda o_xh,y
        sbc o_xh,x
        sta t1
        bmi @left
        bne @right
        lda t0
        cmp #2
        bcc @vy
@right: jsr vx_pos
        stz o_face,x
        bra @vy
@left:  cmp #$FF
        bne @l2
        lda t0
        cmp #$FE
        bcs @vy
@l2:    jsr vx_neg
        lda #1
        sta o_face,x
@vy:    ldy player
        sec
        lda o_yl,y
        sbc o_yl,x
        sta t0
        lda o_yh,y
        sbc o_yh,x
        sta t1
        bmi @up
        bne @down
        lda t0
        cmp #2
        bcc @mv
@down:  jsr vy_pos
        bra @mv
@up:    cmp #$FF
        bne @u2
        lda t0
        cmp #$FE
        bcs @mv
@u2:    jsr vy_neg
@mv:    jsr move_x
        jmp move_y

mv_gchase:
        stz o_vxl,x
        stz o_vxh,x
        ldy player
        cpy #$FF
        beq @fall
        sec
        lda o_xl,y
        sbc o_xl,x
        sta t0
        lda o_xh,y
        sbc o_xh,x
        bmi @left
        bne @right
        lda t0
        cmp #4
        bcc @fall
@right: jsr vx_pos
        stz o_face,x
        bra @fall
@left:  cmp #$FF
        bne @l2
        lda t0
        cmp #$FC
        bcs @fall
@l2:    jsr vx_neg
        lda #1
        sta o_face,x
@fall:  jsr apply_gravity
        jsr move_y
        jsr land
        jmp move_x

mv_linear:
        jsr move_x
        jsr move_y
        lda o_state,x
        and #(ST_HITX|ST_HITY)
        beq @o
        lda #$FF
        sta o_type,x
        rts
@o:     jsr check_out
        bcc @d
        lda #$FF
        sta o_type,x
@d:     rts

apply_gravity:
        ldy #T_GRAV
        clc
        lda o_vyl,x
        adc (tp),y
        sta o_vyl,x
        iny
        lda o_vyh,x
        adc (tp),y
        sta o_vyh,x
        bmi @d
        ldy #T_MAXFALL
        lda o_vyl,x
        cmp (tp),y
        iny
        lda o_vyh,x
        sbc (tp),y
        bcc @d
        ldy #T_MAXFALL
        lda (tp),y
        sta o_vyl,x
        iny
        lda (tp),y
        sta o_vyh,x
@d:     rts

; after vertical move: stop on floor / ceiling, probe for standing
land:
        lda o_state,x
        and #ST_HITY
        beq @probe
        stz o_vyl,x
        stz o_vyh,x
        lda o_state,x
        and #ST_GROUND
        beq @d
        stz o_yf,x
        rts
@probe: lda o_vyh,x
        bmi @d
        ldy #T_FLAGS
        lda (tp),y
        and #F_SOLIDBG
        beq @d
        jsr calc_hy
        ldy #T_HH
        lda (tp),y
        clc
        adc cy
        sta cy
        lda cy+1
        adc #0
        sta cy+1
        lda cy
        and #$07
        bne @d
        jsr test_hedge
        bcs @gr
        lda t3
        and #TF_PLATFORM
        beq @d
@gr:    lda o_state,x
        ora #ST_GROUND
        sta o_state,x
        stz o_vyl,x
        stz o_vyh,x
        stz o_yf,x
@d:     rts

; ---------------------------------------------------------------- movement + tile collision
calc_hx:                        ; cx = x + HX
        ldy #T_HX
        lda (tp),y
        clc
        adc o_xl,x
        sta cx
        lda o_xh,x
        adc #0
        sta cx+1
        rts

calc_hy:                        ; cy = y + HY
        ldy #T_HY
        lda (tp),y
        clc
        adc o_yl,x
        sta cy
        lda o_yh,x
        adc #0
        sta cy+1
        rts

store_x_from_cx:                ; x = cx - HX
        ldy #T_HX
        sec
        lda cx
        sbc (tp),y
        sta o_xl,x
        lda cx+1
        sbc #0
        sta o_xh,x
        stz o_xf,x
        rts

store_y_from_cy:                ; y = cy - HY
        ldy #T_HY
        sec
        lda cy
        sbc (tp),y
        sta o_yl,x
        lda cy+1
        sbc #0
        sta o_yh,x
        stz o_yf,x
        rts

move_x:
        clc
        lda o_xf,x
        adc o_vxl,x
        sta o_xf,x
        lda o_vxh,x
        sta t0
        lda o_xl,x
        adc t0
        sta o_xl,x
        lda t0
        and #$80
        beq @pos
        lda #$FF
@pos:   adc o_xh,x
        sta o_xh,x
        ldy #T_FLAGS
        lda (tp),y
        and #F_SOLIDBG
        beq @done
        lda o_vxh,x
        bmi @left
        ora o_vxl,x
        beq @done
        jsr calc_hx             ; right edge = x + HX + HW - 1
        ldy #T_HW
        lda (tp),y
        dec a
        clc
        adc cx
        sta cx
        lda cx+1
        adc #0
        sta cx+1
        jsr test_vedge
        bcc @done
        lda cx
        and #$F8
        sta cx
        ldy #T_HW
        sec
        lda cx
        sbc (tp),y
        sta cx
        lda cx+1
        sbc #0
        sta cx+1
        jsr store_x_from_cx
        bra @hit
@left:  jsr calc_hx
        jsr test_vedge
        bcc @done
        lda cx
        and #$F8
        clc
        adc #8
        sta cx
        lda cx+1
        adc #0
        sta cx+1
        jsr store_x_from_cx
@hit:   lda o_state,x
        ora #ST_HITX
        sta o_state,x
@done:  jmp clamp_x

move_y:
        jsr calc_hy             ; old bottom -> t6/t7
        ldy #T_HH
        lda (tp),y
        dec a
        clc
        adc cy
        sta t6
        lda cy+1
        adc #0
        sta t7
        clc
        lda o_yf,x
        adc o_vyl,x
        sta o_yf,x
        lda o_vyh,x
        sta t0
        lda o_yl,x
        adc t0
        sta o_yl,x
        lda t0
        and #$80
        beq @pos
        lda #$FF
@pos:   adc o_yh,x
        sta o_yh,x
        ldy #T_FLAGS
        lda (tp),y
        and #F_SOLIDBG
        bne @col
        jmp clamp_y
@col:   lda o_vyh,x
        bmi @up
        ora o_vyl,x
        beq @done
        jsr calc_hy             ; bottom edge
        ldy #T_HH
        lda (tp),y
        dec a
        clc
        adc cy
        sta cy
        lda cy+1
        adc #0
        sta cy+1
        jsr test_hedge
        bcs @block
        lda t3
        and #TF_PLATFORM
        beq @done
        lda t6                  ; platforms only stop us when we cross their top
        and #$F8
        sta t6
        lda cy
        and #$F8
        sta t4
        lda t6
        cmp t4
        lda t7
        sbc cy+1
        bcs @done
@block: lda cy
        and #$F8
        sta cy
        ldy #T_HH
        sec
        lda cy
        sbc (tp),y
        sta cy
        lda cy+1
        sbc #0
        sta cy+1
        jsr store_y_from_cy
        lda o_state,x
        ora #(ST_GROUND|ST_HITY)
        sta o_state,x
        bra @done
@up:    jsr calc_hy
        jsr test_hedge
        bcc @done
        lda cy
        and #$F8
        clc
        adc #8
        sta cy
        lda cy+1
        adc #0
        sta cy+1
        jsr store_y_from_cy
        lda o_state,x
        ora #ST_HITY
        sta o_state,x
@done:  jmp clamp_y

; keep inside the world when F_STAYIN
clamp_x:
        ldy #T_FLAGS
        lda (tp),y
        and #F_STAYIN
        beq @d
        lda o_xh,x
        bpl @max
        stz o_xl,x
        stz o_xh,x
        stz o_xf,x
        bra @hit
@max:   ldy #T_W
        lda (tp),y
        clc
        adc o_xl,x
        sta t0
        lda o_xh,x
        adc #0
        sta t1
        lda worldw
        cmp t0
        lda worldw+1
        sbc t1
        bcs @d
        ldy #T_W
        sec
        lda worldw
        sbc (tp),y
        sta o_xl,x
        lda worldw+1
        sbc #0
        sta o_xh,x
        stz o_xf,x
@hit:   lda o_state,x
        ora #ST_HITX
        sta o_state,x
@d:     rts

clamp_y:
        ldy #T_FLAGS
        lda (tp),y
        and #F_STAYIN
        beq @d
        lda o_yh,x
        bpl @max
        stz o_yl,x
        stz o_yh,x
        stz o_yf,x
        lda #ST_HITY
        bra @hit
@max:   ldy #T_H
        lda (tp),y
        clc
        adc o_yl,x
        sta t0
        lda o_yh,x
        adc #0
        sta t1
        lda worldh
        cmp t0
        lda worldh+1
        sbc t1
        bcs @d
        ldy #T_H
        sec
        lda worldh
        sbc (tp),y
        sta o_yl,x
        lda worldh+1
        sbc #0
        sta o_yh,x
        stz o_yf,x
        lda #(ST_HITY|ST_GROUND)
@hit:   ora o_state,x
        sta o_state,x
@d:     rts

; vertical edge at cx, from y+HY down HH pixels -> C = blocked
test_vedge:
        jsr calc_hy
        ldy #T_HH
        lda (tp),y
        sta t2
@l:     jsr solid_at
        bcs @d
        lda t2
        cmp #9
        bcc @last
        sbc #8
        sta t2
        lda cy
        clc
        adc #8
        sta cy
        bcc @l
        inc cy+1
        bra @l
@last:  dec a
        clc
        adc cy
        sta cy
        bcc @t
        inc cy+1
@t:     jmp solid_at
@d:     rts

; horizontal edge at cy, from x+HX across HW pixels
; out: t3 = OR of tile flags, C = any solid
test_hedge:
        jsr calc_hx
        stz t3
        ldy #T_HW
        lda (tp),y
        sta t2
@l:     jsr solid_at
        ora t3
        sta t3
        lda t2
        cmp #9
        bcc @last
        sbc #8
        sta t2
        lda cx
        clc
        adc #8
        sta cx
        bcc @l
        inc cx+1
        bra @l
@last:  dec a
        clc
        adc cx
        sta cx
        bcc @t
        inc cx+1
@t:     jsr solid_at
        ora t3
        sta t3
        lsr a
        rts

; tile flags at pixel (cx, cy) -> A = flags, C = solid.  Preserves X.
solid_at:
        lda cx+1
        bmi @outx
        lda cx
        cmp worldw
        lda cx+1
        sbc worldw+1
        bcs @outx
        lda cy+1
        bmi @outy
        lda cy
        cmp worldh
        lda cy+1
        sbc worldh+1
        bcs @outy
        lda cy+1                ; ty = cy >> 3
        lsr a
        lda cy
        ror a
        lsr a
        lsr a
        sta t5
        lda cx+1                ; tx = cx >> 3
        lsr a
        lda cx
        ror a
        lsr a
        lsr a
        sta sa_tx
        asl a
        sta ptr2
        lda t5
        lsr a
        bcc @even
        pha
        lda ptr2
        ora #$80
        sta ptr2
        pla
@even:  ora #>WIN
        sta ptr2+1
        jsr brk_test            ; broken cell? -> tile 0
        beq @norm
        cly
        bra @fl
@norm:  lda (ptr2)
        tay
@fl:    lda (tflags),y
        pha
        lsr a
        pla
        rts
@outx:  lda #TF_SOLID
        sec
        rts
@outy:  lda #0
        clc
        rts

; X = object, tp set -> C = completely outside the world
check_out:
        ldy #T_W
        lda (tp),y
        clc
        adc o_xl,x
        lda o_xh,x
        adc #0
        bmi @out
        lda o_xh,x
        bmi @iny
        lda o_xl,x
        cmp worldw
        lda o_xh,x
        sbc worldw+1
        bcs @out
@iny:   ldy #T_H
        lda (tp),y
        clc
        adc o_yl,x
        lda o_yh,x
        adc #0
        bmi @out
        lda o_yh,x
        bmi @in
        lda o_yl,x
        cmp worldh
        lda o_yh,x
        sbc worldh+1
        bcs @out
@in:    clc
        rts
@out:   sec
        rts

animate:
        lda o_vxl,x
        ora o_vxh,x
        ora o_vyl,x
        ora o_vyh,x
        bne @mv
        ldy #T_FLAGS
        lda (tp),y
        and #F_ANIMALWAYS
        bne @mv
        stz o_frame,x
        stz o_atime,x
        rts
@mv:    ldy #T_ANIMSPD
        lda (tp),y
        beq @d
        sta t0
        inc o_atime,x
        lda o_atime,x
        cmp t0
        bcc @d
        stz o_atime,x
        inc o_frame,x
        lda o_frame,x
        ldy #T_NFRAMES
        cmp (tp),y
        bcc @d
        stz o_frame,x
@d:     rts

; ---------------------------------------------------------------- hitboxes
calc_hitbox:
        lda o_type,x
        jsr set_tp
        ldy #T_HX
        lda (tp),y
        clc
        adc o_xl,x
        sta hb_ll,x
        lda o_xh,x
        adc #0
        sta hb_lh,x
        ldy #T_HW
        lda (tp),y
        clc
        adc hb_ll,x
        sta hb_rl,x
        lda hb_lh,x
        adc #0
        sta hb_rh,x
        ldy #T_HY
        lda (tp),y
        clc
        adc o_yl,x
        sta hb_tl,x
        lda o_yh,x
        adc #0
        sta hb_th,x
        ldy #T_HH
        lda (tp),y
        clc
        adc hb_tl,x
        sta hb_bl,x
        lda hb_th,x
        adc #0
        sta hb_bh,x
        rts

compute_hitboxes:
        ldx #0
@l:     lda o_type,x
        cmp #$FF
        beq @n
        jsr calc_hitbox
@n:     inx
        cpx #MAX_OBJ
        bne @l
        rts

; X, Y = objects -> C = hitboxes overlap
overlap:
        lda hb_ll,x             ; A.l < B.r
        cmp hb_rl,y
        lda hb_lh,x
        sbc hb_rh,y
        bpl @no
        lda hb_ll,y             ; B.l < A.r
        cmp hb_rl,x
        lda hb_lh,y
        sbc hb_rh,x
        bpl @no
        lda hb_tl,x             ; A.t < B.b
        cmp hb_bl,y
        lda hb_th,x
        sbc hb_bh,y
        bpl @no
        lda hb_tl,y             ; B.t < A.b
        cmp hb_bl,x
        lda hb_th,y
        sbc hb_bh,x
        bpl @no
        sec
        rts
@no:    clc
        rts

; ---------------------------------------------------------------- camera + sprites
update_camera:
        ldx camobj
        cpx #$FF
        beq @clamp
        lda o_type,x
        jsr set_tp
        ldy #T_W
        lda (tp),y
        lsr a
        clc
        adc o_xl,x
        sta camx
        lda o_xh,x
        adc #0
        sta camx+1
        sec
        lda camx
        sbc #128
        sta camx
        lda camx+1
        sbc #0
        sta camx+1
        ldy #T_H
        lda (tp),y
        lsr a
        clc
        adc o_yl,x
        sta camy
        lda o_yh,x
        adc #0
        sta camy+1
        sec
        lda camy
        sbc #120
        sta camy
        lda camy+1
        sbc #0
        sta camy+1
@clamp: lda camx+1
        bpl @x1
        stz camx
        stz camx+1
@x1:    sec                     ; max = worldw - 256
        lda worldw
        sta t0
        lda worldw+1
        sbc #1
        sta t1
        bpl @x2
        stz t0
        stz t1
@x2:    lda t0
        cmp camx
        lda t1
        sbc camx+1
        bcs @y0
        lda t0
        sta camx
        lda t1
        sta camx+1
@y0:    lda camy+1
        bpl @y1
        stz camy
        stz camy+1
@y1:    sec                     ; max = worldh - 240
        lda worldh
        sbc #240
        sta t0
        lda worldh+1
        sbc #0
        sta t1
        bpl @y2
        stz t0
        stz t1
@y2:    lda t0
        cmp camy
        lda t1
        sbc camy+1
        bcs @d
        lda t0
        sta camy
        lda t1
        sta camy+1
@d:     rts

build_sat:
        lda #<sat_buf
        sta satp
        lda #>sat_buf
        sta satp+1
        stz satn
        lda hudoff
        bne @objs
        jsr draw_hud
@objs:  ldx #0
@l:     lda o_type,x
        cmp #$FF
        beq @n
        jsr draw_obj
@n:     inx
        cpx #MAX_OBJ
        bne @l
@c:     lda satn                ; hide the unused entries
        cmp #64
        beq @d
        lda #0
        ldy #0
        sta (satp),y
        iny
        sta (satp),y
        jsr sat_next
        bra @c
@d:     rts

sat_next:
        clc
        lda satp
        adc #8
        sta satp
        bcc @n
        inc satp+1
@n:     inc satn
        rts

draw_obj:
        lda satn
        cmp #64
        bcc @go
@skp:   rts
@go:    lda o_type,x
        jsr set_tp
        sec                     ; sx = x - camx
        lda o_xl,x
        sbc camx
        sta t0
        lda o_xh,x
        sbc camx+1
        sta t1
        beq @xok
        cmp #$FF
        bne @skp
        lda t0
        cmp #$E0
        bcc @skp
@xok:   sec                     ; sy = y - camy
        lda o_yl,x
        sbc camy
        sta t2
        lda o_yh,x
        sbc camy+1
        sta t3
        beq @y0
        cmp #$FF
        bne @skp
        lda t2
        cmp #$E0
        bcc @skp
        bra @yok
@y0:    lda t2
        cmp #240
        bcs @skp
@yok:   clc
        lda t2
        adc #64
        ldy #0
        sta (satp),y
        lda t3
        adc #0
        and #$03
        iny
        sta (satp),y
        clc
        lda t0
        adc #32
        iny
        sta (satp),y
        lda t1
        adc #0
        and #$03
        iny
        sta (satp),y
        ldy #T_FRAMES           ; pattern code = frames[frame]
        lda (tp),y
        sta ptr
        iny
        lda (tp),y
        sta ptr+1
        lda o_frame,x
        asl a
        tay
        lda (ptr),y
        sta t4
        iny
        lda (ptr),y
        sta t5
        ldy #4
        lda t4
        sta (satp),y
        iny
        lda t5
        sta (satp),y
        ldy #T_FLAGS
        lda (tp),y
        sta t6
        ldy #T_PAL
        lda (tp),y
        and #$0F
        sta t4
        lda t6
        and #F_FRONT
        beq @nf
        lda t4
        ora #$80
        sta t4
@nf:    ldy #T_ATTRHI
        lda (tp),y
        sta t5
        lda t6
        and #F_FLIP
        beq @nflip
        lda o_face,x
        beq @nflip
        lda t5
        ora #$08
        sta t5
@nflip: ldy #6
        lda t4
        sta (satp),y
        iny
        lda t5
        sta (satp),y
        jsr sat_next
@skip:  rts

; ---------------------------------------------------------------- block transfer
; (blk_op lives in RAM, see reset)

; =====================================================================
        .segment "CODE2"
; =====================================================================

; ---------------------------------------------------------------- HUD
draw_hud:
        LDW ptr2, d_hud
        lda (ptr2)
        sta t7
        bne @go
        rts
@go:    inc ptr2
        bne @e
        inc ptr2+1
@e:     lda (ptr2)
        tax
        lda counters_l,x
        sta t0
        lda counters_h,x
        sta t1
        jsr to_dec
        ldy #3
        lda (ptr2),y
        sta t6
        lda #5
        sec
        sbc t6
        tax
        ldy #1
        lda (ptr2),y
        sta t4
        ldy #2
        lda (ptr2),y
        sta t5
@dg:    cpx #5
        beq @ne
        lda satn
        cmp #64
        bcs @ne
        clc
        lda t5
        adc #64
        ldy #0
        sta (satp),y
        lda #0
        adc #0
        iny
        sta (satp),y
        clc
        lda t4
        adc #32
        iny
        sta (satp),y
        lda #0
        adc #0
        iny
        sta (satp),y
        lda dig,x
        asl a
        clc
        adc DATA+H_DIGITS
        iny
        sta (satp),y
        lda DATA+H_DIGITS+1
        adc #0
        iny
        sta (satp),y
        lda #$8F                ; palette 15, in front
        iny
        sta (satp),y
        lda #0
        iny
        sta (satp),y
        jsr sat_next
        clc
        lda t4
        adc #8
        sta t4
        inx
        bra @dg
@ne:    clc
        lda ptr2
        adc #4
        sta ptr2
        bcc @nx
        inc ptr2+1
@nx:    dec t7
        beq @x
        jmp @e
@x:     rts

; t0/t1 -> dig[0..4]
to_dec:
        ldx #0
@k:     stz dig,x
@s:     sec
        lda t0
        sbc pow_l,x
        sta t2
        lda t1
        sbc pow_h,x
        bcc @nx
        sta t1
        lda t2
        sta t0
        inc dig,x
        bra @s
@nx:    inx
        cpx #5
        bne @k
        rts
pow_l:  .byte <10000, <1000, <100, <10, <1
pow_h:  .byte >10000, >1000, >100, >10, >1

; ---------------------------------------------------------------- sound
psg_init:
        lda #$FF
        sta PSG_MVOL
        stz PSG_LFOF
        stz PSG_LFOC
        ldx #5
@l:     stx PSG_CH
        stz PSG_CTRL
        lda #$FF
        sta PSG_BAL
        stz PSG_NOISE
        dex
        bpl @l
        stz sfx_len
        rts

; A = sound number.  record: wave, vol, perL, perH, dL, dH, len, decay
play_sfx:
        asl a
        asl a
        asl a
        tay
        lda (d_sfx),y
        sta sfx_wave
        iny
        lda (d_sfx),y
        sta sfx_vol
        iny
        lda (d_sfx),y
        sta sfx_per
        iny
        lda (d_sfx),y
        sta sfx_per+1
        iny
        lda (d_sfx),y
        sta sfx_dlt
        iny
        lda (d_sfx),y
        sta sfx_dlt+1
        iny
        lda (d_sfx),y
        sta sfx_len
        iny
        lda (d_sfx),y
        sta sfx_dec
        sta sfx_dct
        jsr sfx_silence
        lda sfx_wave
        cmp #3
        beq @noise
        stz sfx_noise
        lda #5
        sta PSG_CH
        stz PSG_NOISE
        lda #$40                ; reset waveform write index
        sta PSG_CTRL
        stz PSG_CTRL
        lda sfx_wave
        asl a
        asl a
        asl a
        asl a
        asl a
        tay
        ldx #32
@w:     lda wave_tab,y
        sta PSG_WAVE
        iny
        dex
        bne @w
        jmp sfx_write
@noise: lda #1
        sta sfx_noise
        jmp sfx_write

sfx_write:
        lda sfx_noise
        bne @n
        lda #5
        sta PSG_CH
        stz PSG_NOISE
        lda sfx_per
        sta PSG_FL
        lda sfx_per+1
        and #$0F
        sta PSG_FH
        lda sfx_vol
        and #$1F
        ora #$80
        sta PSG_CTRL
        rts
@n:     lda #5
        sta PSG_CH
        lda sfx_per
        and #$1F
        ora #$80
        sta PSG_NOISE
        lda sfx_vol
        and #$1F
        ora #$80
        sta PSG_CTRL
        rts

sfx_silence:
        lda #5
        sta PSG_CH
        stz PSG_CTRL
        stz PSG_NOISE
        rts

sfx_update:
        lda sfx_len
        beq @d
        dec sfx_len
        beq @off
        clc
        lda sfx_per
        adc sfx_dlt
        sta sfx_per
        lda sfx_per+1
        adc sfx_dlt+1
        sta sfx_per+1
        lda sfx_dec
        beq @w
        dec sfx_dct
        bne @w
        lda sfx_dec
        sta sfx_dct
        lda sfx_vol
        beq @w
        dec sfx_vol
@w:     jmp sfx_write
@off:   jmp sfx_silence
@d:     rts

wave_tab:
        ; 0 square
        .byte 31,31,31,31,31,31,31,31,31,31,31,31,31,31,31,31
        .byte  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        ; 1 saw
        .byte  0, 1, 2, 3, 4, 5, 6, 7, 8, 9,10,11,12,13,14,15
        .byte 16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31
        ; 2 triangle
        .byte  0, 2, 4, 6, 8,10,12,14,16,18,20,22,24,26,28,30
        .byte 31,29,27,25,23,21,19,17,15,13,11, 9, 7, 5, 3, 1


; ---------------------------------------------------------------- music
; Song data lives in its own banks and is paged into the $C000 window only
; while the player runs (the scene map normally sits there).
;
; music block (data area): instrPtr(2) sceneMusicPtr(2) nSongs(1) {bank, addrL, addrH}*
; song (in bank):  tempo, nOrders, loopOrder($FF = no loop), orderPtr(2)*nOrders
; pattern:         rows, chanPtr(2)*5
; channel stream:  $01-$60 note+1, len | $61 off, len | $62 rest, len | $70+i instrument | $FF idle
; instrument (16): flags(bit0 noise), noisePitch, sweepL, sweepH, envLen, envPtr(2), wavePtr(2)

music_init:
        LDW ptr, DATA+H_MUSIC
        ldy #0
        lda (ptr),y
        sta d_instr
        iny
        lda (ptr),y
        sta d_instr+1
        iny
        lda (ptr),y
        sta d_scmus
        iny
        lda (ptr),y
        sta d_scmus+1
        clc
        lda ptr
        adc #5
        sta d_songs
        lda ptr+1
        adc #0
        sta d_songs+1
        lda #$FF
        sta mus_cur
        stz mus_on
        rts

; A = song number
music_play:
        cmp mus_cur
        bne @new
        ldx mus_on              ; same song already playing: keep going
        beq @new
        rts
@new:   pha
        jsr music_stop
        pla
        sta mus_cur
        sta t0
        asl a
        clc
        adc t0
        tay
        lda (d_songs),y
        sta mus_bank
        iny
        lda (d_songs),y
        sta msong
        iny
        lda (d_songs),y
        sta msong+1
        tma #$40
        sta mus_save
        lda mus_bank
        tam #$40
        ldy #0
        lda (msong),y
        sta mus_tempo
        iny
        lda (msong),y
        sta mus_nord
        iny
        lda (msong),y
        sta mus_loop
        stz mus_ord
        jsr mus_load_pattern
        lda mus_save
        tam #$40
        ldx #NMUSCH-1
@c:     lda #$FF
        sta m_wave,x
        stz m_on,x
        stz m_inst,x
        dex
        bpl @c
        lda #1
        sta mus_tick
        sta mus_on
        rts

music_stop:
        stz mus_on
        lda #$FF
        sta mus_cur
        ldx #NMUSCH-1
@l:     stx PSG_CH
        stz PSG_CTRL
        stz m_on,x
        dex
        bpl @l
        lda #4
        sta PSG_CH
        stz PSG_NOISE
        rts

; song bank must be mapped.  loads order mus_ord
mus_load_pattern:
        lda mus_ord
        asl a
        clc
        adc #3
        tay
        lda (msong),y
        sta mptr
        iny
        lda (msong),y
        sta mptr+1
        lda (mptr)
        sta mus_plen
        ldx #0
        ldy #1
@l:     lda (mptr),y
        sta m_ptrl,x
        iny
        lda (mptr),y
        sta m_ptrh,x
        iny
        stz m_wait,x
        inx
        cpx #NMUSCH
        bne @l
        stz mus_row
        rts

music_update:
        lda mus_on
        bne @go
        rts
@go:    tma #$40
        sta mus_save
        lda mus_bank
        tam #$40
        dec mus_tick
        bne @fx
        lda mus_tempo
        sta mus_tick
        jsr mus_row_step
        lda mus_on
        beq @out
@fx:    ldx #0
@l:     jsr mus_ch_fx
        inx
        cpx #NMUSCH
        bne @l
@out:   lda mus_save
        tam #$40
        rts

mus_row_step:
        lda mus_row
        cmp mus_plen
        bcc @go
        inc mus_ord
        lda mus_ord
        cmp mus_nord
        bcc @ld
        lda mus_loop
        cmp #$FF
        bne @lp
        jmp music_stop
@lp:    sta mus_ord
@ld:    jsr mus_load_pattern
@go:    ldx #0
@ch:    jsr mus_ch_row
        inx
        cpx #NMUSCH
        bne @ch
        inc mus_row
        rts

mget:   lda (mptr)
        inc mptr
        bne @d
        inc mptr+1
@d:     rts

; X = channel: read the stream when its wait is over
mus_ch_row:
        lda m_wait,x
        beq @read
        cmp #$FF
        beq @d
        dec m_wait,x
@d:     rts
@read:  lda m_ptrl,x
        sta mptr
        lda m_ptrh,x
        sta mptr+1
@next:  jsr mget
        cmp #$FF
        beq @idle
        cmp #$70
        bcc @nc
        and #$0F
        sta m_inst,x
        bra @next
@nc:    cmp #$61
        beq @off
        cmp #$62
        beq @rest
        dec a
        sta t0
        jsr mget
        dec a
        sta m_wait,x
        jsr mus_note_on
        bra @save
@off:   stz m_on,x
        stx PSG_CH
        stz PSG_CTRL
@rest:  jsr mget
        dec a
        sta m_wait,x
        bra @save
@idle:  lda #$FF
        sta m_wait,x
@save:  lda mptr
        sta m_ptrl,x
        lda mptr+1
        sta m_ptrh,x
        rts

mus_iptr:                       ; iptr = d_instr + inst*16
        lda m_inst,x
        asl a
        asl a
        asl a
        asl a
        clc
        adc d_instr
        sta iptr
        lda d_instr+1
        adc #0
        sta iptr+1
        rts

; X = channel, t0 = note (0 = C1)
mus_note_on:
        jsr mus_iptr
        stx PSG_CH
        lda (iptr)
        and #$01
        bne @noise
        cpx #4
        bne @nn
        stz PSG_NOISE
@nn:    lda m_inst,x
        cmp m_wave,x
        beq @wok
        sta m_wave,x
        stz PSG_CTRL
        lda #$40
        sta PSG_CTRL
        stz PSG_CTRL
        ldy #7
        lda (iptr),y
        sta mwp
        iny
        lda (iptr),y
        sta mwp+1
        ldy #0
@w:     lda (mwp),y
        sta PSG_WAVE
        iny
        cpy #32
        bne @w
@wok:   lda t0
        asl a
        tay
        lda note_tab,y
        sta m_perl,x
        lda note_tab+1,y
        sta m_perh,x
        bra @com
@noise: ldy #1
        lda (iptr),y
        ora #$80
        sta PSG_NOISE
        lda #$FF
        sta m_wave,x
@com:   stz m_envp,x
        lda #1
        sta m_on,x
        jmp mus_write_freq

mus_write_freq:                 ; channel already selected
        lda m_perl,x
        sta PSG_FL
        lda m_perh,x
        and #$0F
        sta PSG_FH
        rts

; X = channel: volume envelope and pitch sweep, once per frame
mus_ch_fx:
        lda m_on,x
        bne @go
        rts
@go:    jsr mus_iptr
        stx PSG_CH
        ldy #5
        lda (iptr),y
        sta mwp
        iny
        lda (iptr),y
        sta mwp+1
        ldy #4
        lda (iptr),y
        sta t1
        lda m_envp,x
        cmp t1
        bcc @in
        lda t1
        dec a
        bra @get
@in:    inc m_envp,x
@get:   tay
        lda (mwp),y
        and #$1F
        ora #$80
        sta PSG_CTRL
        ldy #2
        lda (iptr),y
        iny
        ora (iptr),y
        beq @d
        ldy #2
        clc
        lda m_perl,x
        adc (iptr),y
        sta m_perl,x
        iny
        lda m_perh,x
        adc (iptr),y
        sta m_perh,x
        jsr mus_write_freq
@d:     rts

; PSG periods for C1..B8 (3579545 / 32 / f)
note_tab:
        .word $D5C, $C9D, $BE7, $B3C, $A9B, $A02, $973, $8EB, $86B, $7F2, $780, $714
        .word $6AE, $64E, $5F4, $59E, $54D, $501, $4B9, $475, $435, $3F9, $3C0, $38A
        .word $357, $327, $2FA, $2CF, $2A7, $281, $25D, $23B, $21B, $1FC, $1E0, $1C5
        .word $1AC, $194, $17D, $168, $153, $140, $12E, $11D, $10D, $0FE, $0F0, $0E2
        .word $0D6, $0CA, $0BE, $0B4, $0AA, $0A0, $097, $08F, $087, $07F, $078, $071
        .word $06B, $065, $05F, $05A, $055, $050, $04C, $047, $043, $040, $03C, $039
        .word $035, $032, $030, $02D, $02A, $028, $026, $024, $022, $020, $01E, $01C
        .word $01B, $019, $018, $016, $015, $014, $013, $012, $011, $010, $00F, $00E

; ---------------------------------------------------------------- events
; event list: [size] conditions... 0 actions... 0   ... terminated by size 0
run_events:
        LDW evp, d_gev
        jsr run_list
        lda pending
        cmp #$FF
        bne @d
        LDW evp, d_sev
        jsr run_list
@d:     rts

run_list:
@ev:    lda (evp)
        beq @end
        sta ev_size
        clc
        lda evp
        adc #1
        sta cp
        lda evp+1
        adc #0
        sta cp+1
        jsr run_event
        clc
        lda evp
        adc ev_size
        sta evp
        bcc @n
        inc evp+1
@n:     lda pending
        cmp #$FF
        beq @ev
@end:   rts

run_event:
        lda #$FF
        sta selA
        sta selB
        lda (cp)
        cmp #C_COLLIDE
        bne @1
        jmp it_collide
@1:     cmp #C_EACH
        bne @2
        lda #<f_true
        sta itfilt
        lda #>f_true
        sta itfilt+1
        lda #2
        jmp it_single
@2:     cmp #C_OUTSIDE
        bne @3
        lda #<f_outside
        sta itfilt
        lda #>f_outside
        sta itfilt+1
        lda #2
        jmp it_single
@3:     cmp #C_TOUCH
        bne @4
        ldy #2
        lda (cp),y
        sta it_tb
        lda #<f_touch
        sta itfilt
        lda #>f_touch
        sta itfilt+1
        lda #3
        jmp it_single
@4:     jsr eval_conds
        bcc @f
        jmp run_actions
@f:     rts

; collision iterator: [C_COLLIDE, typeA, typeB]
it_collide:
        ldy #1
        lda (cp),y
        sta it_ta
        iny
        lda (cp),y
        sta it_tb
        clc
        lda cp
        adc #3
        sta restp
        lda cp+1
        adc #0
        sta restp+1
        stz it_i
@li:    ldx it_i
        lda o_type,x
        cmp it_ta
        bne @ni
        stz it_j
@lj:    ldy it_j
        cpy it_i
        beq @nj
        lda o_type,y
        cmp it_tb
        bne @nj
        ldx it_i
        jsr overlap
        bcc @nj
        lda it_i
        sta selA
        lda it_j
        sta selB
        jsr eval_rest
        bcc @nj
        jsr run_actions
        lda pending
        cmp #$FF
        bne @done
        ldx it_i
        lda o_type,x
        cmp it_ta
        bne @ni
@nj:    inc it_j
        lda it_j
        cmp #MAX_OBJ
        bne @lj
@ni:    inc it_i
        lda it_i
        cmp #MAX_OBJ
        bne @li
@done:  rts

; single-type iterator. A = bytes used by the iterator condition
it_single:
        clc
        adc cp
        sta restp
        lda cp+1
        adc #0
        sta restp+1
        ldy #1
        lda (cp),y
        sta it_ta
        stz it_i
@l:     ldx it_i
        lda o_type,x
        cmp it_ta
        bne @n
        jsr call_filt
        bcc @n
        lda it_i
        sta selA
        jsr eval_rest
        bcc @n
        jsr run_actions
        lda pending
        cmp #$FF
        bne @d
@n:     inc it_i
        lda it_i
        cmp #MAX_OBJ
        bne @l
@d:     rts

call_filt:
        jmp (itfilt)

f_true: sec
        rts

f_outside:
        lda o_type,x
        jsr set_tp
        jmp check_out

f_touch:                        ; tile flags under the hitbox centre & mask
        clc
        lda hb_ll,x
        adc hb_rl,x
        sta cx
        lda hb_lh,x
        adc hb_rh,x
        cmp #$80
        ror a
        sta cx+1
        ror cx
        clc
        lda hb_tl,x
        adc hb_bl,x
        sta cy
        lda hb_th,x
        adc hb_bh,x
        cmp #$80
        ror a
        sta cy+1
        ror cy
        jsr solid_at
        and it_tb
        cmp #1
        rts

eval_rest:
        LDW cp, restp
        ; fall through
eval_conds:
@loop:  lda (cp)
        bne @c
        clc
        lda cp
        adc #1
        sta ap
        lda cp+1
        adc #0
        sta ap+1
        sec
        rts
@c:     sta c_op
        and #$7F
        cmp #NCONDS
        bcc @ok
        lda #0
@ok:    tay
        lda cond_len,y
        sta nargs
        jsr fetch_cp
        lda c_op
        and #$7F
        cmp #NCONDS
        bcc @ok2
        lda #0
@ok2:   jsr call_cond
        lda #0
        rol a
        bit c_op
        bpl @np
        eor #1
@np:    lsr a
        bcs @loop
        rts

fetch_cp:
        ldx #0
        ldy #1
@l:     cpx nargs
        beq @d
        lda (cp),y
        sta args,x
        inx
        iny
        bra @l
@d:     tya
        clc
        adc cp
        sta cp
        bcc @x
        inc cp+1
@x:     rts

fetch_ap:
        ldx #0
        ldy #1
@l:     cpx nargs
        beq @d
        lda (ap),y
        sta args,x
        inx
        iny
        bra @l
@d:     tya
        clc
        adc ap
        sta ap
        bcc @x
        inc ap+1
@x:     rts

call_cond:
        asl a
        tay
        lda cond_tab+1,y
        pha
        lda cond_tab,y
        pha
        rts

cond_len:
        .byte 0, 2, 1, 1, 2, 1, 1, 1, 1, 4, 3, 0, 1, 1, 1, 3
cond_tab:
        .word c_true-1, c_true-1, c_true-1, c_true-1
        .word c_true-1, c_press-1, c_held-1, c_notheld-1
        .word c_every-1, c_ctr-1, c_count-1, c_start-1
        .word c_random-1, c_ground-1, c_hitwall-1, c_val-1

c_true: sec
        rts
c_press:
        lda padpress
        and args
        cmp #1
        rts
c_held: lda pad
        and args
        cmp #1
        rts
c_notheld:
        lda pad
        and args
        beq @t
        clc
        rts
@t:     sec
        rts
c_every:
        ldx args
        lda tfired,x
        cmp #1
        rts
c_start:
        lda scene_first
        cmp #1
        rts
c_random:
        jsr rand
        cmp args
        bcs @f
        sec
        rts
@f:     clc
        rts
c_ctr:  ldx args
        lda counters_l,x
        sta t0
        lda counters_h,x
        sta t1
        lda args+2
        sta t2
        lda args+3
        sta t3
        lda args+1
        jmp cmp16op
c_count:
        stz t0
        stz t1
        ldx #0
@l:     lda o_type,x
        cmp args
        bne @n
        inc t0
@n:     inx
        cpx #MAX_OBJ
        bne @l
        lda args+2
        sta t2
        stz t3
        lda args+1
        jmp cmp16op
c_ground:
        lda #<cb_ground
        sta cbvec
        lda #>cb_ground
        sta cbvec+1
        jmp cond_any
c_hitwall:
        lda #<cb_hitwall
        sta cbvec
        lda #>cb_hitwall
        sta cbvec+1
        jmp cond_any
c_val:  lda #<cb_val
        sta cbvec
        lda #>cb_val
        sta cbvec+1
        jmp cond_any

cb_ground:
        lda o_state,x
        and #ST_GROUND
        cmp #1
        rts
cb_hitwall:
        lda o_state,x
        and #ST_HITX
        cmp #1
        rts
cb_val: lda o_val,x
        sta t0
        stz t1
        lda args+2
        sta t2
        stz t3
        lda args+1
        jmp cmp16op

; target in args[0]: $FE = A, $FD = B, else any instance of that type
cond_any:
        lda args
        cmp #$FE
        beq @a
        cmp #$FD
        beq @b
        ldx #0
@l:     lda o_type,x
        cmp args
        bne @n
        jsr call_cb
        bcc @n
        lda selA
        cmp #$FF
        bne @s
        stx selA
@s:     sec
        rts
@n:     inx
        cpx #MAX_OBJ
        bne @l
        clc
        rts
@a:     ldx selA
        bra @c
@b:     ldx selB
@c:     cpx #$FF
        beq @f
        lda o_type,x
        cmp #$FF
        beq @f
        jmp call_cb
@f:     clc
        rts

call_cb:
        jmp (cbvec)

; t0/t1 <op> t2/t3, A = op (0 = 1 != 2 < 3 >= 4 > 5 <=) -> C
cmp16op:
        sta t4
        lda t0
        cmp t2
        bne @ne
        lda t1
        cmp t3
        bne @ne
        lda #1
        bra @se
@ne:    lda #0
@se:    sta t5
        lda t0
        cmp t2
        lda t1
        sbc t3
        lda #0
        rol a
        sta t6
        lda t4
        beq @eq
        cmp #1
        beq @neq
        cmp #2
        beq @lt
        cmp #3
        beq @ge
        cmp #4
        beq @gt
        lda t6                  ; <=
        eor #1
        ora t5
        lsr a
        rts
@eq:    lda t5
        lsr a
        rts
@neq:   lda t5
        eor #1
        lsr a
        rts
@lt:    lda t6
        eor #1
        lsr a
        rts
@ge:    lda t6
        lsr a
        rts
@gt:    lda t5
        eor #1
        and t6
        lsr a
        rts

; ---------------------------------------------------------------- actions
run_actions:
@loop:  lda (ap)
        bne @go
        rts
@go:    sta a_op
        cmp #NACTS
        bcc @ok
        rts
@ok:    tay
        lda act_len,y
        sta nargs
        lda act_tgt,y
        sta hastgt
        jsr fetch_ap
        lda hastgt
        beq @single
        lda args
        cmp #$FE
        beq @selA
        cmp #$FD
        beq @selB
        cmp #$FF
        beq @abs
        stz it_k                ; every instance of a type
@tl:    ldx it_k
        lda o_type,x
        cmp args
        bne @tn
        jsr call_act
@tn:    inc it_k
        lda it_k
        cmp #MAX_OBJ
        bne @tl
        bra @next
@selA:  ldx selA
        bra @one
@selB:  ldx selB
@one:   cpx #$FF
        beq @next
        lda o_type,x
        cmp #$FF
        beq @next
        jsr call_act
        bra @next
@abs:   ldx #$FF
@single:
        jsr call_act
@next:  lda pending
        cmp #$FF
        beq @loop
        rts

call_act:
        lda a_op
        asl a
        tay
        lda act_tab+1,y
        pha
        lda act_tab,y
        pha
        rts

NACTS = 25
act_len:
        .byte 0, 1, 7, 3, 3, 1, 1, 1, 1, 5, 5, 2, 2, 2, 3, 3, 3, 1, 0, 0, 1, 1, 0, 2, 2
act_tgt:
        .byte 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1
act_tab:
        .word a_nop-1, a_destroy-1, a_create-1, a_setvx-1
        .word a_setvy-1, a_revx-1, a_revy-1, a_stop-1
        .word a_jump-1, a_setpos-1, a_moveby-1, a_setval-1
        .word a_addval-1, a_setdir-1, a_ctradd-1, a_ctrsub-1
        .word a_ctrset-1, a_goto-1, a_next-1, a_restart-1
        .word a_sound-1, a_music-1, a_mstop-1, a_break-1
        .word a_snap-1

a_nop:  rts
a_destroy:
        lda #$FF
        sta o_type,x
        rts
a_setvx:
        lda args+1
        sta o_vxl,x
        lda args+2
        sta o_vxh,x
        jmp face_from_vx
a_setvy:
        lda args+1
        sta o_vyl,x
        lda args+2
        sta o_vyh,x
        rts
a_revx: jsr neg_vx
        jmp face_from_vx
a_revy: jmp neg_vy
a_stop: stz o_vxl,x
        stz o_vxh,x
        stz o_vyl,x
        stz o_vyh,x
        rts
a_jump: lda o_type,x
        jsr set_tp
        ldy #T_JUMP
        sec
        lda #0
        sbc (tp),y
        sta o_vyl,x
        iny
        lda #0
        sbc (tp),y
        sta o_vyh,x
        rts
a_setpos:
        lda args+1
        sta o_xl,x
        lda args+2
        sta o_xh,x
        lda args+3
        sta o_yl,x
        lda args+4
        sta o_yh,x
        stz o_xf,x
        stz o_yf,x
        jmp calc_hitbox
a_moveby:
        clc
        lda o_xl,x
        adc args+1
        sta o_xl,x
        lda o_xh,x
        adc args+2
        sta o_xh,x
        clc
        lda o_yl,x
        adc args+3
        sta o_yl,x
        lda o_yh,x
        adc args+4
        sta o_yh,x
        jmp calc_hitbox
a_setval:
        lda args+1
        sta o_val,x
        rts
a_addval:
        clc
        lda o_val,x
        adc args+1
        sta o_val,x
        rts
a_setdir:
        lda o_type,x
        jsr set_tp
        lda args+1
        jmp set_dir
a_ctradd:
        ldx args
        clc
        lda counters_l,x
        adc args+1
        sta counters_l,x
        lda counters_h,x
        adc args+2
        sta counters_h,x
        bcc @d
        lda #$FF
        sta counters_l,x
        sta counters_h,x
@d:     rts
a_ctrsub:
        ldx args
        sec
        lda counters_l,x
        sbc args+1
        sta counters_l,x
        lda counters_h,x
        sbc args+2
        sta counters_h,x
        bcs @d
        stz counters_l,x
        stz counters_h,x
@d:     rts
a_ctrset:
        ldx args
        lda args+1
        sta counters_l,x
        lda args+2
        sta counters_h,x
        rts
a_goto: lda args
        sta pending
        rts
a_next: lda curscene
        inc a
        cmp nscenes
        bcc @s
        lda #0
@s:     sta pending
        rts
a_restart:
        lda curscene
        sta pending
        rts
a_sound:
        lda args
        jmp play_sfx
a_music:
        lda args
        jmp music_play
a_mstop:
        jmp music_stop

; snap object X to a grid of args+1 pixels (power of two): x = (x + n/2) & -n
a_snap: lda args+1
        beq @d
        dec a
        eor #$FF
        sta t0                  ; mask
        lda args+1
        lsr a
        sta t1                  ; n/2
        clc
        lda o_xl,x
        adc t1
        and t0
        sta o_xl,x
        bcc @x
        inc o_xh,x
@x:     clc
        lda o_yl,x
        adc t1
        and t0
        sta o_yl,x
        bcc @y
        inc o_yh,x
@y:     stz o_xf,x
        stz o_yf,x
        jmp calc_hitbox
@d:     rts

; break the tiles under object X's hitbox whose flags match args+1:
; they read as tile 0 from now on and tile 0 is drawn there
a_break:
        lda hb_lh,x             ; skip objects outside the map on the left/top
        bmi @d
        lda hb_th,x
        bmi @d
        lda hb_lh,x             ; tx0 = left >> 3
        lsr a
        lda hb_ll,x
        ror a
        lsr a
        lsr a
        sta t2
        sec                     ; tx1 = (right - 1) >> 3
        lda hb_rl,x
        sbc #1
        sta t3
        lda hb_rh,x
        sbc #0
        lsr a
        ror t3
        lsr t3
        lsr t3
        lda hb_th,x             ; ty0
        lsr a
        lda hb_tl,x
        ror a
        lsr a
        lsr a
        sta t4
        sec                     ; ty1
        lda hb_bl,x
        sbc #1
        sta t5
        lda hb_bh,x
        sbc #0
        lsr a
        ror t5
        lsr t5
        lsr t5
        phx
@row:   lda t4
        cmp t5
        beq @r1
        bcs @end
@r1:    lda t4
        cmp #64
        bcs @end
        lda t2
        sta t6
@col:   lda t6
        cmp t3
        beq @c1
        bcs @nrow
@c1:    lda t6
        cmp #64
        bcs @nrow
        jsr brk_cell
        inc t6
        bra @col
@nrow:  inc t4
        bra @row
@end:   plx
@d:     rts

; cell (t6, t4): break it if its tile flags match args+1
brk_cell:
        lda t6
        sta sa_tx
        asl a
        sta ptr2
        lda t4
        lsr a
        bcc @e
        pha
        lda ptr2
        ora #$80
        sta ptr2
        pla
@e:     ora #>WIN
        sta ptr2+1
        lda t4
        sta t5save
        jsr brk_test_ty
        bne @d                  ; already broken
        lda (ptr2)
        tay
        lda (tflags),y
        and args+1
        beq @d
        lda brk_bits            ; set the bit
        ora brk_mask
        ldy brk_idx
        ldx brk_hi
        bne @h
        sta brk_map,y
        bra @q
@h:     sta brk_map+256,y
@q:     ldx brk_n               ; queue BAT write: address = ty*64 + tx
        cpx #32
        bcs @d
        lda t4
        lsr a
        lsr a
        sta brk_qh,x
        lda t4
        asl a
        asl a
        asl a
        asl a
        asl a
        asl a
        ora t6
        sta brk_ql,x
        inc brk_n
@d:     rts

; Z clear (A != 0) if cell (sa_tx, t5) is broken.  uses Y, keeps X
brk_test:
        lda t5
        sta t5save
brk_test_ty:
        lda t5save
        and #$20
        sta brk_hi
        lda t5save
        and #$1F
        asl a
        asl a
        asl a
        sta brk_idx
        lda sa_tx
        lsr a
        lsr a
        lsr a
        ora brk_idx
        sta brk_idx
        tay
        lda sa_tx
        and #7
        tay
        lda bitmask_tab,y
        sta brk_mask
        ldy brk_idx
        lda brk_hi
        bne @h
        lda brk_map,y
        bra @t
@h:     lda brk_map+256,y
@t:     sta brk_bits
        and brk_mask
        rts

bitmask_tab:
        .byte $01, $02, $04, $08, $10, $20, $40, $80

; [target, type, dxL, dxH, dyL, dyH, dirmode]
; target $FF: dx/dy are absolute.  dirmode 0 = default, 1 = like target, 2..5 = dir 0..3
a_create:
        cpx #$FF
        bne @rel
        lda args+2
        sta cx
        lda args+3
        sta cx+1
        lda args+4
        sta cy
        lda args+5
        sta cy+1
        lda args+6
        cmp #2
        bcc @dflt
        sbc #2
        sta t0
        jmp @go
@dflt:  lda #$FF
        sta t0
        jmp @go
@rel:   lda args+6
        beq @dd
        cmp #1
        beq @same
        sec
        sbc #2
        sta t0
        bra @pos
@dd:    lda #$FF
        sta t0
        bra @pos
@same:  lda o_dir,x
        sta t0
@pos:   clc
        lda o_yl,x
        adc args+4
        sta cy
        lda o_yh,x
        adc args+5
        sta cy+1
        lda args+6
        cmp #1
        bne @nomir
        lda o_face,x
        beq @nomir
        lda o_type,x            ; mirrored: x + refW - dx - newW
        jsr set_tp
        ldy #T_W
        lda (tp),y
        sta t2
        lda args+1
        jsr set_tp
        ldy #T_W
        lda (tp),y
        sta t3
        clc
        lda o_xl,x
        adc t2
        sta cx
        lda o_xh,x
        adc #0
        sta cx+1
        sec
        lda cx
        sbc args+2
        sta cx
        lda cx+1
        sbc args+3
        sta cx+1
        sec
        lda cx
        sbc t3
        sta cx
        lda cx+1
        sbc #0
        sta cx+1
        jmp @go
@nomir: clc
        lda o_xl,x
        adc args+2
        sta cx
        lda o_xh,x
        adc args+3
        sta cx+1
@go:    lda args+1
        jmp spawn

; =====================================================================
        .segment "VECTORS"
        .word irq2              ; $FFF6  IRQ2 / BRK
        .word irq1              ; $FFF8  IRQ1 (VDC)
        .word timer_irq         ; $FFFA  timer
        .word nmi               ; $FFFC  NMI
        .word reset             ; $FFFE  reset
