'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Spinner,
  Textarea,
  addToast,
} from '@heroui/react';
import { QRCodeCanvas } from 'qrcode.react';

import {
  SIGN_LAYOUT,
  buildPickupPointQrValue,
  downloadSignPng,
  printSign,
  renderPickupPointSign,
} from '../utils/pickupPointSign';

import { ArrowDownTrayIcon, PrinterIcon } from '@/components/ui/icons';

export interface PickupPointSignTarget {
  buildingId: string;
  buildingName?: string;
  floorDepartmentId: string;
  name: string;
}

export interface PickupPointSignModalProps {
  isOpen: boolean;
  onClose: () => void;
  target: PickupPointSignTarget | null;
}

/**
 * Modal แสดงตัวอย่างและพิมพ์ป้ายจุดรับ-ส่ง (A5)
 * เปิดอัตโนมัติหลังเพิ่มคลีนิก/หอผู้ป่วย (จุดรับ-ส่ง) ใหม่สำเร็จ
 */
export function PickupPointSignModal({
  isOpen,
  onClose,
  target,
}: PickupPointSignModalProps) {
  const qrRef = useRef<HTMLCanvasElement>(null);
  const signRef = useRef<HTMLCanvasElement>(null);
  const [label, setLabel] = useState('');
  const [isRendering, setIsRendering] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const qrValue = useMemo(
    () =>
      target
        ? buildPickupPointQrValue(target.buildingId, target.floorDepartmentId)
        : '',
    [target],
  );

  useEffect(() => {
    if (isOpen && target) {
      setLabel(target.name);
    }
  }, [isOpen, target]);

  const render = useCallback(async () => {
    const qrCanvas = qrRef.current;
    const canvas = signRef.current;

    if (!qrCanvas || !canvas || !qrValue) return;

    setIsRendering(true);
    try {
      await renderPickupPointSign({ canvas, qrCanvas, name: label });
      setIsReady(true);
    } catch (error) {
      setIsReady(false);
      addToast({
        title: 'สร้างป้ายไม่สำเร็จ',
        description:
          error instanceof Error ? error.message : 'เกิดข้อผิดพลาดในการสร้างป้าย',
        color: 'danger',
      });
    } finally {
      setIsRendering(false);
    }
  }, [label, qrValue]);

  // วาดใหม่เมื่อข้อความเปลี่ยน (หน่วงเล็กน้อยระหว่างพิมพ์)
  useEffect(() => {
    if (!isOpen || !target) return;
    const timer = setTimeout(() => {
      void render();
    }, 250);

    return () => clearTimeout(timer);
  }, [isOpen, target, render]);

  const handleClose = () => {
    setIsReady(false);
    onClose();
  };

  const fileLabel = label.replace(/\s+/g, ' ').trim() || target?.name || '';

  return (
    <Modal
      isDismissable={false}
      isOpen={isOpen}
      scrollBehavior="inside"
      size="3xl"
      onClose={handleClose}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          ป้ายจุดรับ-ส่ง (QR Code)
          <span className="text-sm font-normal text-default-500">
            {target?.buildingName ? `${target.buildingName} · ` : ''}
            พิมพ์ลงกระดาษ A5 แนวตั้ง แล้วติดที่จุดรับ-ส่ง
          </span>
        </ModalHeader>
        <ModalBody>
          <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-6">
            <div className="relative flex justify-center bg-default-100 rounded-lg p-3">
              <canvas
                ref={signRef}
                className="w-full max-w-[360px] h-auto shadow-md rounded bg-white"
                style={{ aspectRatio: '1410 / 2000' }}
              />
              {isRendering && !isReady && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Spinner label="กำลังสร้างป้าย..." />
                </div>
              )}
            </div>

            <div className="space-y-4">
              <Textarea
                description="กด Enter เพื่อขึ้นบรรทัดใหม่เอง ถ้าไม่กด ระบบจะตัดบรรทัดให้อัตโนมัติ"
                label="ชื่อจุดรับ-ส่ง บนป้าย"
                minRows={3}
                value={label}
                variant="bordered"
                onValueChange={setLabel}
              />
              <div className="text-xs text-default-500 space-y-1">
                <p className="font-medium text-default-600">ข้อมูลใน QR Code</p>
                <pre className="bg-default-100 rounded p-2 whitespace-pre-wrap break-all">
                  {qrValue && JSON.stringify(JSON.parse(qrValue), null, 2)}
                </pre>
              </div>
            </div>
          </div>

          {/* QR ต้นฉบับ (ซ่อนไว้) ใช้วาดลงป้าย */}
          <div aria-hidden className="hidden">
            {qrValue && (
              <QRCodeCanvas
                ref={qrRef}
                bgColor="#ffffff"
                fgColor="#000000"
                level="M"
                marginSize={0}
                size={SIGN_LAYOUT.qrSize}
                value={qrValue}
              />
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={handleClose}>
            ปิด
          </Button>
          <Button
            color="secondary"
            isDisabled={!isReady || isRendering}
            startContent={<ArrowDownTrayIcon className="w-5 h-5" />}
            variant="flat"
            onPress={() => signRef.current && downloadSignPng(signRef.current, fileLabel)}
          >
            ดาวน์โหลด PNG
          </Button>
          <Button
            color="primary"
            isDisabled={!isReady || isRendering}
            startContent={<PrinterIcon className="w-5 h-5" />}
            onPress={() => signRef.current && printSign(signRef.current, fileLabel)}
          >
            พิมพ์ป้าย (A5)
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
