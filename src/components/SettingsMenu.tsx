import {
  Avatar,
  Badge,
  Button,
  ButtonGroup,
  Code,
  Divider,
  FormControl,
  FormErrorMessage,
  FormHelperText,
  HStack,
  IconButton,
  Input,
  InputGroup,
  Menu,
  MenuButton,
  MenuGroup,
  MenuItem,
  MenuList,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverCloseButton,
  PopoverContent,
  PopoverFooter,
  PopoverHeader,
  PopoverTrigger,
  Tag,
  Text,
  Tooltip,
  VStack,
} from '@chakra-ui/react';
import React, { useEffect, useState } from 'react';
import { BiCalendarHeart, BiTrashAlt, BiUnlink } from 'react-icons/bi';
import { CiSettings } from 'react-icons/ci';
import { TbSlashes } from 'react-icons/tb';
import { GithubHandler } from '../handlers';
import { CustomEditableComponent } from './Editable';

interface SettingsMenuProps {}

const SettingsMenu: React.FC<SettingsMenuProps> = () => {
  const [subdirectory, setSubdirectoryValue] = useState<string | null>(null);

  const [isOpen, setOpen] = useState<'unlink' | 'clear' | 'subdirectory' | 'token' | null>(null);
  const [githubUsername, setGithubUsername] = React.useState('');
  const [githubOwner, setGithubOwner] = React.useState('');
  const [githubRepo, setGithubRepo] = React.useState('');
  const [newRepoURL, setNewRepoURL] = useState('');
  const [newToken, setNewToken] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const unlinkRepo = async () => {
    chrome.storage.sync.set(
      {
        github_leetsync_owner: null,
        github_leetsync_repo: null,
      },
      () => {
        setGithubOwner('');
        setGithubRepo('');
        //refresh the page
        window.location.reload();
      },
    );
  };
  const handleLinkRepo = async () => {
    setError('');
    if (!newRepoURL) return setError('Repository URL is required');
    if (!accessToken) return setError('Access token is required');

    setLoading(true);
    const github = new GithubHandler();
    const result = await github.verifyRepoAccess(newRepoURL);
    setLoading(false);

    if (!result.ok || !result.repo || !result.owner) {
      return setError(result.error || 'Repository not found');
    }
    chrome.storage.sync.set(
      { github_leetsync_owner: result.owner, github_leetsync_repo: result.repo },
      () => {
        console.log('Repository Linked Successfully');
        setGithubOwner(result.owner!);
        setGithubRepo(result.repo!);
        setOpen(null);
      },
    );
  };
  const handleUpdateToken = async () => {
    setError('');
    if (!newToken.trim()) return setError('Personal Access Token is required');

    setLoading(true);
    const github = new GithubHandler();
    const result = await github.authorizeWithToken(newToken);
    setLoading(false);

    if (!result.ok || !result.user) {
      return setError(result.error || 'Invalid Personal Access Token');
    }
    setAccessToken(newToken.trim());
    setGithubUsername(result.user.login);
    setNewToken('');
    setOpen(null);
  };
  const resetAll = () => {
    chrome.storage.sync.clear(() => {
      window.location.reload();
    });
  };

  const trimSubdirectory = (text: string) => {
    return text.replace(/^\/+|\/+$/g, '');
  };

  const saveSubdirectory = async () => {
    setLoading(true);
    //validate the subdirectory
    if (subdirectory === '' || subdirectory === null) {
      //this means the user wants to remove the subdirectory
      await chrome.storage.sync.remove('github_leetsync_subdirectory');
      setLoading(false);
      return;
    }
    if (!subdirectory?.match(/^[a-zA-Z0-9-_/]+$/)) {
      setLoading(false);

      return setError('Invalid subdirectory');
    }

    await chrome.storage.sync.set({
      github_leetsync_subdirectory: trimSubdirectory(subdirectory),
    });
    setLoading(false);
  };

  useEffect(() => {
    chrome.storage.sync.get(
      [
        'github_username',
        'github_leetsync_owner',
        'github_leetsync_repo',
        'github_leetsync_token',
        'github_leetsync_subdirectory',
      ],
      (result) => {
        const {
          github_username,
          github_leetsync_owner,
          github_leetsync_repo,
          github_leetsync_token,
          github_leetsync_subdirectory,
        } = result;
        setGithubUsername(github_username);
        setGithubOwner(github_leetsync_owner || github_username);
        setGithubRepo(github_leetsync_repo);
        setAccessToken(github_leetsync_token);
        setSubdirectoryValue(github_leetsync_subdirectory);
      },
    );
  }, []);

  if (!githubUsername || !githubRepo || !accessToken) return null;
  return (
    <Menu size={'lg'} placement="bottom-end">
      <MenuButton as={IconButton} aria-label="Options" icon={<CiSettings />} variant="outline" />
      <MenuList fontSize={'14px'}>
        <HStack px={4} py={2}>
          <Avatar name={githubUsername} size="sm" />
          <VStack spacing={0} align="flex-start">
            <Text fontSize={'sm'} fontWeight={'semibold'}>
              {githubUsername}
            </Text>
            <Text fontSize={'xs'} color={'gray.500'}>
              {githubRepo}
            </Text>
          </VStack>
        </HStack>
        <Divider />
        <MenuGroup title="General">
          <Popover
            isOpen={isOpen === 'unlink'}
            onClose={() => setOpen(null)}
            placement="bottom-start"
            closeOnBlur={false}
          >
            <PopoverTrigger>
              <MenuItem
                h="100%"
                icon={<BiUnlink fontSize={'1.2rem'} />}
                minH="40px"
                onClick={() => setOpen('unlink')}
                closeOnSelect={false}
              >
                Change or unlink repo
              </MenuItem>
            </PopoverTrigger>
            <PopoverContent zIndex={1000000}>
              <PopoverHeader fontWeight="semibold">Change or unlink repo</PopoverHeader>
              <PopoverArrow />
              <PopoverCloseButton />
              <PopoverBody>
                <FormControl isInvalid={!!error}>
                  <Input
                    placeholder="New Repository URL"
                    value={newRepoURL}
                    onChange={(e) => {
                      setNewRepoURL(e.target.value);
                    }}
                    size="sm"
                  />
                  {!error ? (
                    <FormHelperText fontSize={'xs'}>Paste the new repository URL.</FormHelperText>
                  ) : (
                    <FormErrorMessage fontSize={'xs'}>{error}</FormErrorMessage>
                  )}
                </FormControl>
              </PopoverBody>
              <PopoverFooter display="flex" justifyContent="flex-end">
                <HStack w="100%" justify={'space-between'}>
                  <Button
                    colorScheme={'red'}
                    variant={'outline'}
                    size="sm"
                    onClick={unlinkRepo}
                    isDisabled={loading}
                  >
                    Unlink Repo
                  </Button>
                  <ButtonGroup size="sm">
                    <Button variant="outline" isLoading={loading} onClick={() => setOpen(null)}>
                      Cancel
                    </Button>
                    <Button
                      colorScheme="green"
                      onClick={handleLinkRepo}
                      isDisabled={loading || !newRepoURL}
                    >
                      Save
                    </Button>
                  </ButtonGroup>
                </HStack>
              </PopoverFooter>
            </PopoverContent>
          </Popover>
          <Popover
            isOpen={isOpen === 'subdirectory'}
            onClose={() => setOpen(null)}
            closeOnBlur={false}
          >
            <PopoverTrigger>
              <Tooltip label="You can now specify a subdirectory in you repo where your next submissions will be uploaded to.">
                <MenuItem
                  h="100%"
                  icon={<TbSlashes fontSize={'1.2rem'} />}
                  minH="40px"
                  onClick={() => setOpen('subdirectory')}
                  closeOnSelect={false}
                >
                  Set a subdirectory{' '}
                </MenuItem>
              </Tooltip>
            </PopoverTrigger>
            <PopoverContent zIndex={10000} w="400px" paddingBottom={'1rem'}>
              <PopoverHeader fontWeight="semibold">Set Subdirectory</PopoverHeader>
              <Text fontSize="sm" padding="2">
                if you set it to <Code fontSize="xs">/LinkedList/Easy</Code>, your next submissions
                will be uploaded there.
              </Text>
              <PopoverArrow />
              <PopoverCloseButton />
              <PopoverBody>
                <FormControl isInvalid={!!error}>
                  <InputGroup size="sm">
                    <CustomEditableComponent
                      value={subdirectory || ''}
                      defaultValue={subdirectory || ''}
                      onChange={(value) => setSubdirectoryValue(value)}
                      onSubmit={saveSubdirectory}
                      props={{
                        isDisabled: loading,
                        placeholder: 'No subdirectory set',
                      }}
                    />
                  </InputGroup>
                  {!error ? (
                    <FormHelperText fontSize={'xs'}>
                      You next submissions will be uploaded at{' '}
                      <Code fontSize="xs">
                        {`${githubOwner || githubUsername}/${githubRepo}/${
                          (subdirectory && trimSubdirectory(subdirectory)) || ''
                        }`}
                      </Code>
                    </FormHelperText>
                  ) : (
                    <FormErrorMessage fontSize={'xs'}>{error}</FormErrorMessage>
                  )}
                </FormControl>
              </PopoverBody>
            </PopoverContent>
          </Popover>

          <Popover
            isOpen={isOpen === 'token'}
            onClose={() => {
              setError('');
              setOpen(null);
            }}
            placement="bottom-start"
            closeOnBlur={false}
          >
            <PopoverTrigger>
              <MenuItem
                h="100%"
                icon={<BiUnlink fontSize={'1.2rem'} />}
                minH="40px"
                onClick={() => {
                  setError('');
                  setOpen('token');
                }}
                closeOnSelect={false}
              >
                Update GitHub PAT
              </MenuItem>
            </PopoverTrigger>
            <PopoverContent zIndex={1000000}>
              <PopoverHeader fontWeight="semibold">Update Personal Access Token</PopoverHeader>
              <PopoverArrow />
              <PopoverCloseButton />
              <PopoverBody>
                <FormControl isInvalid={!!error}>
                  <Input
                    type="password"
                    placeholder="github_pat_..."
                    value={newToken}
                    onChange={(e) => {
                      setNewToken(e.target.value);
                      if (error) setError('');
                    }}
                    size="sm"
                  />
                  {!error ? (
                    <FormHelperText fontSize={'xs'}>
                      Paste a new Fine-Grained PAT to rotate your token.
                    </FormHelperText>
                  ) : (
                    <FormErrorMessage fontSize={'xs'}>{error}</FormErrorMessage>
                  )}
                </FormControl>
              </PopoverBody>
              <PopoverFooter display="flex" justifyContent="flex-end">
                <ButtonGroup size="sm">
                  <Button variant="outline" isLoading={loading} onClick={() => setOpen(null)}>
                    Cancel
                  </Button>
                  <Button
                    colorScheme="green"
                    onClick={handleUpdateToken}
                    isLoading={loading}
                    isDisabled={loading || !newToken.trim()}
                  >
                    Save
                  </Button>
                </ButtonGroup>
              </PopoverFooter>
            </PopoverContent>
          </Popover>

          <MenuItem
            h="100%"
            icon={<BiCalendarHeart fontSize={'1.2rem'} />}
            minH="40px"
            onClick={() => window.open('https://strawpoll.com/polls/wAg3AEW0Oy8', '_blank')}
          >
            Set a reminder{' '}
            <Badge size="sm" fontSize={'xs'} colorScheme="gray">
              Soon 🤩
            </Badge>
          </MenuItem>
        </MenuGroup>
        <Divider />
        <MenuGroup title="Danger Area">
          <Popover
            isOpen={isOpen === 'clear'}
            onClose={() => setOpen(null)}
            placement="bottom-start"
            closeOnBlur={false}
          >
            <PopoverTrigger>
              <MenuItem
                h="100%"
                icon={<BiTrashAlt fontSize={'1.2rem'} />}
                bgColor={'red.50'}
                color="red.500"
                minH="40px"
                onClick={() => setOpen('clear')}
                closeOnSelect={false}
              >
                Reset All
              </MenuItem>
            </PopoverTrigger>
            <PopoverContent zIndex={1000000}>
              <PopoverHeader fontWeight="semibold">Reset all your data</PopoverHeader>
              <PopoverArrow />
              <PopoverCloseButton />
              <PopoverBody>
                <Text fontSize={'sm'}>
                  This will reset all your data, including your linked GitHub repository and solved
                  problems data. This action cannot be undone.
                </Text>
              </PopoverBody>
              <PopoverFooter display="flex" justifyContent="flex-end">
                <ButtonGroup size="sm">
                  <Button variant="outline" isLoading={loading} onClick={() => setOpen(null)}>
                    Cancel
                  </Button>
                  <Button colorScheme={'red'} variant={'outline'} size="sm" onClick={resetAll}>
                    I understand, Reset All
                  </Button>
                </ButtonGroup>
              </PopoverFooter>
            </PopoverContent>
          </Popover>
        </MenuGroup>
      </MenuList>
    </Menu>
  );
};
export default SettingsMenu;
