import { Module } from '@nestjs/common'
import { PlayersModule } from '../players/players.module.js'
import { InternalController } from './internal.controller.js'

@Module({
    imports: [PlayersModule],
    controllers: [InternalController],
})
export class InternalModule {}
