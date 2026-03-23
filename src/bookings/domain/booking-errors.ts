import { BadRequestException, ConflictException } from '@nestjs/common';

export class HoldClaimFailedError extends ConflictException {
  constructor() {
    super('Hold is no longer active or already claimed');
  }
}

export class HoldSlotConflictError extends ConflictException {
  constructor() {
    super('Slot is no longer available');
  }
}

export class InvalidStaffServiceCombinationError extends BadRequestException {
  constructor() {
    super('Selected staff member does not provide the selected service');
  }
}

