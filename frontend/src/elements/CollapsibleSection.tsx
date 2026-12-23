import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import UnstyledButton from '@/elements/buttons/UnstyledButton.tsx';
import Box from '@/elements/layout/Box.tsx';
import Collapse from '@/elements/layout/Collapse.tsx';
import Text from '@/elements/typography/Text.tsx';
import { makeComponentHookable } from 'shared';
import Icon, { type IconLike } from '@/elements/data-display/Icon.tsx';
import ThemeIcon from '@/elements/data-display/ThemeIcon.tsx';

interface CollapsibleSectionProps {
  icon: IconLike;
  title: string;
  className?: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  children: React.ReactNode;
}

function CollapsibleSection({ icon, title, className, enabled, onToggle, children }: CollapsibleSectionProps) {
  return (
    <Box
      className={className}
      style={{
        background: enabled ? 'var(--secondary)' : 'transparent',
        border: `1px solid var(--border)`,
        borderRadius: 8,
        overflow: 'hidden',
        transition: 'all 0.15s ease',
      }}
    >
      <UnstyledButton
        onClick={() => onToggle(!enabled)}
        style={{
          width: '100%',
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <ThemeIcon size={28} radius={6} variant='light' color={enabled ? 'blue' : 'gray'}>
          <Icon icon={icon} />
        </ThemeIcon>
        <Text size='sm' fw={500} c={enabled ? undefined : 'dimmed'} style={{ flex: 1, textAlign: 'left' }}>
          {title}
        </Text>
        <FontAwesomeIcon
          icon={faChevronDown}
          size='xs'
          style={{
            color: 'var(--muted-foreground)',
            transform: enabled ? 'rotate(0deg)' : 'rotate(-90deg)',
            transition: 'transform 0.15s ease',
          }}
        />
      </UnstyledButton>
      <Collapse expanded={enabled}>
        <Box px='sm' pb='sm' pt={4}>
          {children}
        </Box>
      </Collapse>
    </Box>
  );
}

export default makeComponentHookable(CollapsibleSection);
