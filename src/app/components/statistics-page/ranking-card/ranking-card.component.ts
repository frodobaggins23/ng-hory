import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { Rank, RankIconComponent } from '../rank-icon/rank-icon.component';
import { ElevationPipe } from '../../../pipes/elevation.pipe';
import { IconComponent } from '../../icon/icon.component';

@Component({
  selector: 'app-statistics-ranking-card',
  imports: [RankIconComponent, ElevationPipe, IconComponent],
  templateUrl: './ranking-card.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './ranking-card.component.scss',
})
export class RankingCardComponent {
  @Input({ required: true }) mountain!: string;
  @Input({ required: true }) visits!: number;
  @Input({ required: true }) rank!: Rank;
  @Input({ required: true }) elevation!: number;
  @Input({ required: true }) altitude!: number;
  @Input({ required: true }) sharePercentage!: number;
}
