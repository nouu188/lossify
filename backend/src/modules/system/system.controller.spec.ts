import { Test, TestingModule } from '@nestjs/testing';
import { SystemController } from './system.controller';
import { SystemService } from './system.service';

describe('SystemController', () => {
  let systemController: SystemController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SystemController],
      providers: [SystemService],
    }).compile();

    systemController = module.get<SystemController>(SystemController);
  });

  describe('root', () => {
    it('returns the starter response', () => {
      expect(systemController.getHello()).toBe('Hello World!');
    });
  });
});
